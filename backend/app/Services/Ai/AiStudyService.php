<?php

namespace App\Services\Ai;

use App\Models\AiStudyItem;
use App\Models\User;

/** Study tools: summaries, quizzes, flashcards, study plans, concept explanations, translation. */
class AiStudyService
{
    public const TYPES = ['summary', 'quiz', 'flashcards', 'plan', 'explain', 'translate'];

    public function __construct(
        private readonly AiManager $manager,
        private readonly PromptBuilder $prompts,
        private readonly KnowledgeBase $knowledge,
        private readonly AiUsageService $usage,
        private readonly AiChatService $chat,
    ) {}

    /**
     * @param  array<string, mixed>  $input  already validated by the controller
     *
     * @throws AiException
     */
    public function generate(User $user, string $type, array $input, ?string $requestedLanguage): AiStudyItem
    {
        $this->chat->assertAvailable();

        if (! AiSettings::get('study_enabled')) {
            throw new AiException('AI_STUDY_DISABLED', 'The AI study tools are currently turned off.', 503);
        }

        $this->usage->assertWithinLimits($user);

        $language = $this->chat->resolveLanguage($input['language'] ?? $requestedLanguage, $user);
        [$task, $schema, $userContent, $retrievalQuery] = $this->spec($type, $input, $language);
        $sources = $retrievalQuery !== '' ? $this->knowledge->search($retrievalQuery, $user, 4) : [];

        $request = new AiRequest(
            system: $this->prompts->studySystem($language, $task, $schema, $sources),
            messages: [['role' => 'user', 'content' => $userContent]],
            maxTokens: 3200,
            temperature: 0.4,
            modelOverride: $this->manager->modelOverride(),
        );

        $provider = $this->manager->provider();
        $started = microtime(true);

        try {
            $result = $provider->complete($request);
            $data = TextTools::extractJson($result->text);
            $payload = $data ? $this->normalize($type, $data) : null;

            if ($payload === null) {
                throw new AiException('AI_BAD_OUTPUT', 'The AI could not produce usable material this time. Please try again.', 502);
            }
        } catch (AiException $e) {
            $this->usage->record($user, 'study_'.$type, $provider, null, 'error', $e->errorCode, (int) round((microtime(true) - $started) * 1000));
            throw $e;
        }

        $this->usage->record($user, 'study_'.$type, $provider, $result, 'ok', null, (int) round((microtime(true) - $started) * 1000));

        $payload['sources'] = $this->knowledge->publicSources($sources);
        $payload['progress'] = (object) [];

        return AiStudyItem::create([
            'user_id' => $user->id,
            'type' => $type,
            'title' => TextTools::limit((string) ($payload['title'] ?: ($input['topic'] ?? $input['concept'] ?? ucfirst($type))), 200),
            'topic' => isset($input['topic']) ? TextTools::limit((string) $input['topic'], 200) : (isset($input['concept']) ? TextTools::limit((string) $input['concept'], 200) : null),
            'language' => $language,
            'payload' => $payload,
        ]);
    }

    /** @return array{0: string, 1: string, 2: string, 3: string} task, schema, user content, retrieval query */
    private function spec(string $type, array $input, string $language): array
    {
        $topic = trim((string) ($input['topic'] ?? ''));
        $text = trim(TextTools::clean((string) ($input['text'] ?? '')));
        $material = $text !== '' ? $this->prompts->wrapUserMaterial($text) : '';

        return match ($type) {
            'summary' => [
                'Summarize the dental topic or the provided material into structured study notes, preserving important scientific terminology.',
                '{"title": string, "summary": string (Markdown, structured with short headings), "key_points": [string, ...up to 10], "terms": [{"term": string, "definition": string}, ...up to 12]}',
                $text !== '' ? "Summarize this material:\n{$material}" : "Summarize the topic: {$topic}",
                $text !== '' ? mb_substr($text, 0, 300) : $topic,
            ],
            'quiz' => [
                'Create '.(int) $input['count'].' multiple-choice questions at '.$input['difficulty'].' difficulty on the topic. Each question has exactly 4 options, exactly one correct option, and a short educational explanation. Do not repeat questions.',
                '{"title": string, "questions": [{"question": string, "options": [string, string, string, string], "correct_index": integer 0-3, "explanation": string}, ...]}',
                $text !== '' ? "Topic: {$topic}\nBase the questions on this material:\n{$material}" : "Topic: {$topic}",
                $topic.' '.mb_substr($text, 0, 200),
            ],
            'flashcards' => [
                'Create '.(int) $input['count'].' concise study flashcards (front = question or term, back = answer or definition) on the topic.',
                '{"title": string, "cards": [{"front": string, "back": string}, ...]}',
                $text !== '' ? "Topic: {$topic}\nBase the cards on this material:\n{$material}" : "Topic: {$topic}",
                $topic.' '.mb_substr($text, 0, 200),
            ],
            'plan' => [
                'Create a realistic '.(int) $input['days'].'-day study plan for the topic, about '.(int) $input['minutes_per_day'].' minutes per day. Order the days from fundamentals to review. Each day has a focus and 2-5 concrete tasks.',
                '{"title": string, "goal": string, "days": [{"day": integer, "focus": string, "tasks": [string, ...], "minutes": integer}, ...]}',
                "Topic: {$topic}",
                $topic,
            ],
            'explain' => [
                'Explain the dental concept clearly for a student. If a comparison concept is given, compare both (similarities, differences, when each applies). Give one short example and list common mistakes.',
                '{"title": string, "explanation": string (Markdown), "example": string, "common_mistakes": [string, ...up to 6]}',
                'Concept: '.trim((string) $input['concept']).(! empty($input['compare_with']) ? "\nCompare with: ".trim((string) $input['compare_with']) : ''),
                trim((string) $input['concept']),
            ],
            'translate' => [
                'Translate the dental educational text into '.$this->prompts->languageName((string) $input['target_language']).'. Keep the scientific meaning exact, keep standard Latin/English terms where they are the accepted term, and list the key terminology pairs.',
                '{"title": string, "translation": string, "glossary": [{"source": string, "target": string}, ...up to 15]}',
                "Translate this text:\n{$material}",
                '',
            ],
            default => throw new AiException('AI_UNKNOWN_TOOL', 'Unknown study tool.', 404),
        };
    }

    /** @return array<string, mixed>|null */
    private function normalize(string $type, array $data): ?array
    {
        $str = fn (mixed $v, int $max = 4000): string => is_scalar($v) ? TextTools::limit(trim((string) $v), $max) : '';
        $strings = function (mixed $list, int $limit, int $max = 400) use ($str): array {
            $out = [];

            foreach (is_array($list) ? $list : [] as $item) {
                $value = $str($item, $max);

                if ($value !== '') {
                    $out[] = $value;
                }

                if (count($out) >= $limit) {
                    break;
                }
            }

            return $out;
        };

        switch ($type) {
            case 'summary':
                $summary = $str($data['summary'] ?? '', 8000);

                if ($summary === '') {
                    return null;
                }

                $terms = [];

                foreach (is_array($data['terms'] ?? null) ? $data['terms'] : [] as $t) {
                    $term = $str($t['term'] ?? '', 120);
                    $definition = $str($t['definition'] ?? '', 500);

                    if ($term !== '' && $definition !== '' && count($terms) < 12) {
                        $terms[] = ['term' => $term, 'definition' => $definition];
                    }
                }

                return ['title' => $str($data['title'] ?? '', 200), 'summary' => $summary, 'key_points' => $strings($data['key_points'] ?? [], 10), 'terms' => $terms];

            case 'quiz':
                $questions = [];

                foreach (is_array($data['questions'] ?? null) ? $data['questions'] : [] as $q) {
                    $options = $strings($q['options'] ?? [], 6, 300);
                    $correct = $q['correct_index'] ?? null;
                    $question = $str($q['question'] ?? '', 600);

                    if ($question === '' || count($options) < 2 || ! is_int($correct) || $correct < 0 || $correct >= count($options)) {
                        continue;
                    }

                    $questions[] = ['question' => $question, 'options' => $options, 'correct_index' => $correct, 'explanation' => $str($q['explanation'] ?? '', 800)];

                    if (count($questions) >= 15) {
                        break;
                    }
                }

                return $questions === [] ? null : ['title' => $str($data['title'] ?? '', 200), 'questions' => $questions];

            case 'flashcards':
                $cards = [];

                foreach (is_array($data['cards'] ?? null) ? $data['cards'] : [] as $c) {
                    $front = $str($c['front'] ?? '', 400);
                    $back = $str($c['back'] ?? '', 800);

                    if ($front !== '' && $back !== '' && count($cards) < 40) {
                        $cards[] = ['front' => $front, 'back' => $back];
                    }
                }

                return $cards === [] ? null : ['title' => $str($data['title'] ?? '', 200), 'cards' => $cards];

            case 'plan':
                $days = [];

                foreach (is_array($data['days'] ?? null) ? $data['days'] : [] as $i => $d) {
                    $tasks = $strings($d['tasks'] ?? [], 8, 300);
                    $focus = $str($d['focus'] ?? '', 300);

                    if ($focus === '' || $tasks === [] || count($days) >= 30) {
                        continue;
                    }

                    $days[] = ['day' => count($days) + 1, 'focus' => $focus, 'tasks' => $tasks, 'minutes' => max(0, min(600, (int) ($d['minutes'] ?? 0)))];
                }

                return $days === [] ? null : ['title' => $str($data['title'] ?? '', 200), 'goal' => $str($data['goal'] ?? '', 600), 'days' => $days];

            case 'explain':
                $explanation = $str($data['explanation'] ?? '', 8000);

                return $explanation === '' ? null : [
                    'title' => $str($data['title'] ?? '', 200),
                    'explanation' => $explanation,
                    'example' => $str($data['example'] ?? '', 2000),
                    'common_mistakes' => $strings($data['common_mistakes'] ?? [], 6),
                ];

            case 'translate':
                $translation = $str($data['translation'] ?? '', 12000);

                if ($translation === '') {
                    return null;
                }

                $glossary = [];

                foreach (is_array($data['glossary'] ?? null) ? $data['glossary'] : [] as $g) {
                    $source = $str($g['source'] ?? '', 160);
                    $target = $str($g['target'] ?? '', 160);

                    if ($source !== '' && $target !== '' && count($glossary) < 15) {
                        $glossary[] = ['source' => $source, 'target' => $target];
                    }
                }

                return ['title' => $str($data['title'] ?? '', 200), 'translation' => $translation, 'glossary' => $glossary];
        }

        return null;
    }
}
