<?php

namespace App\Services\Ai;

/** Text helpers shared by the knowledge base and the study tools. */
final class TextTools
{
    /** Valid UTF-8, no control characters, normalized line endings. */
    public static function clean(string $text): string
    {
        $text = mb_convert_encoding($text, 'UTF-8', 'UTF-8');
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        $text = preg_replace('/[^\P{C}\n\t]/u', '', $text) ?? '';
        $text = preg_replace("/[ \t]+/u", ' ', $text) ?? '';
        $text = preg_replace("/\n{3,}/", "\n\n", $text) ?? '';

        return trim($text);
    }

    /**
     * Search normalization for Kurdish Sorani, Arabic and English: lowercase, unify Arabic/Persian
     * letter variants, drop diacritics, tatweel and zero-width joiners.
     */
    public static function normalizeForSearch(string $text): string
    {
        $text = mb_strtolower($text);
        $text = preg_replace('/[\x{064B}-\x{065F}\x{0670}\x{0640}\x{200C}\x{200D}\x{200E}\x{200F}]/u', '', $text) ?? '';
        $text = strtr($text, [
            'ك' => 'ک', 'ي' => 'ی', 'ى' => 'ی', 'ئ' => 'ی',
            'أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ۆ' => 'و', 'ؤ' => 'و',
            'ە' => 'ه', 'ة' => 'ه', 'ێ' => 'ی', 'ڵ' => 'ل', 'ڕ' => 'ر',
        ]);

        return $text;
    }

    /** Very common words that must not trigger document retrieval on their own. */
    private const STOPWORDS = [
        'what', 'is', 'are', 'the', 'and', 'for', 'with', 'how', 'why', 'when', 'where', 'which', 'who', 'does', 'do', 'can', 'could',
        'would', 'should', 'about', 'between', 'difference', 'explain', 'tell', 'me', 'please', 'give', 'show', 'was', 'were', 'has',
        'have', 'had', 'this', 'that', 'these', 'those', 'from', 'into', 'of', 'in', 'on', 'to', 'an', 'as', 'at', 'by', 'or', 'it', 'be',
        'ما', 'ماذا', 'هو', 'هي', 'هل', 'كيف', 'لماذا', 'متى', 'أين', 'اين', 'من', 'في', 'على', 'عن', 'إلى', 'الى', 'مع', 'هذا', 'هذه',
        'ذلك', 'التي', 'الذي', 'و', 'او', 'أو', 'ان', 'أن', 'إن', 'كل', 'بين', 'اشرح', 'لي', 'يمكن',
        'چی', 'چییە', 'ئایا', 'چۆن', 'بۆچی', 'کەی', 'لە', 'بە', 'ئەو', 'ئەم', 'کە', 'بۆ', 'لەگەڵ', 'هەیە', 'دەبێت', 'دەکرێت',
        'تکایە', 'ڕوونی', 'بکەرەوە', 'وەک', 'یان', 'هەر', 'ئەوە', 'ئەمە', 'نێوان', 'جیاوازی', 'ئەگەر', 'ئەوەی',
    ];

    /** @var array<string, true>|null */
    private static ?array $stopSet = null;

    /** @return array<int, string> */
    public static function searchTokens(string $text, int $max = 12): array
    {
        self::$stopSet ??= array_fill_keys(array_map(fn (string $w) => self::normalizeForSearch($w), self::STOPWORDS), true);

        $normalized = self::normalizeForSearch($text);
        $parts = preg_split('/[^\p{L}\p{N}]+/u', $normalized, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $tokens = [];

        foreach ($parts as $part) {
            if (mb_strlen($part) < 2 || isset($tokens[$part]) || isset(self::$stopSet[$part])) {
                continue;
            }

            $tokens[$part] = true;

            if (count($tokens) >= $max) {
                break;
            }
        }

        return array_keys($tokens);
    }

    /**
     * Split text into overlapping chunks on paragraph/sentence boundaries.
     *
     * @return array<int, string>
     */
    public static function chunk(string $text, int $size = 1100, int $overlap = 150): array
    {
        $text = self::clean($text);

        if ($text === '') {
            return [];
        }

        $units = [];

        foreach (preg_split("/\n{2,}/", $text) ?: [] as $paragraph) {
            $paragraph = trim($paragraph);

            if ($paragraph === '') {
                continue;
            }

            if (mb_strlen($paragraph) <= $size) {
                $units[] = $paragraph;

                continue;
            }

            foreach (preg_split('/(?<=[.!?؟۔])\s+/u', $paragraph) ?: [] as $sentence) {
                while (mb_strlen($sentence) > $size) {
                    $units[] = mb_substr($sentence, 0, $size);
                    $sentence = mb_substr($sentence, $size);
                }

                if (trim($sentence) !== '') {
                    $units[] = trim($sentence);
                }
            }
        }

        $chunks = [];
        $current = '';

        foreach ($units as $unit) {
            if ($current !== '' && mb_strlen($current) + mb_strlen($unit) + 2 > $size) {
                $chunks[] = $current;
                $tail = mb_substr($current, max(0, mb_strlen($current) - $overlap));
                $current = trim($tail.' '.$unit);
            } else {
                $current = $current === '' ? $unit : $current."\n\n".$unit;
            }
        }

        if (trim($current) !== '') {
            $chunks[] = $current;
        }

        return array_values($chunks);
    }

    /** Decode a JSON object from model output that may be wrapped in prose or code fences. */
    public static function extractJson(string $raw): ?array
    {
        $raw = trim($raw);
        $raw = preg_replace('/^```(?:json)?\s*|\s*```$/i', '', $raw) ?? $raw;
        $start = strpos($raw, '{');
        $end = strrpos($raw, '}');

        if ($start === false || $end === false || $end <= $start) {
            return null;
        }

        $decoded = json_decode(substr($raw, $start, $end - $start + 1), true);

        return is_array($decoded) ? $decoded : null;
    }

    public static function limit(string $text, int $length): string
    {
        return mb_strlen($text) > $length ? rtrim(mb_substr($text, 0, $length - 1)).'…' : $text;
    }
}
