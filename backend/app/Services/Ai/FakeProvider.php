<?php

namespace App\Services\Ai;

/**
 * Deterministic provider for automated tests and offline demos (AI_PROVIDER=fake).
 * It never contacts a network and never produces medical content.
 */
class FakeProvider implements AiProvider
{
    /** @var array<int, string> */
    public static array $queue = [];

    /** @var array<int, AiRequest> */
    public static array $requests = [];

    public static function reset(): void
    {
        self::$queue = [];
        self::$requests = [];
    }

    public static function queue(string ...$responses): void
    {
        foreach ($responses as $response) {
            self::$queue[] = $response;
        }
    }

    public function name(): string
    {
        return 'fake';
    }

    public function model(): string
    {
        return 'fake-1';
    }

    public function complete(AiRequest $request): AiResult
    {
        self::$requests[] = $request;
        $messages = $request->messages;
        $last = (string) (end($messages)['content'] ?? '');

        if (str_contains($last, 'FORCE_FAIL')) {
            throw new AiException('AI_UNAVAILABLE', 'The AI service is temporarily unavailable.', 503);
        }

        $text = array_shift(self::$queue) ?? 'FAKE_REPLY: '.mb_substr($last, 0, 80);

        return new AiResult($text, max(1, intdiv(mb_strlen($last), 4)), max(1, intdiv(mb_strlen($text), 4)), 'fake-1', 'end_turn');
    }

    public function stream(AiRequest $request, callable $onDelta): AiResult
    {
        self::$requests[] = $request;
        $messages = $request->messages;
        $last = (string) (end($messages)['content'] ?? '');

        if (str_contains($last, 'FORCE_FAIL')) {
            throw new AiException('AI_UNAVAILABLE', 'The AI service is temporarily unavailable.', 503);
        }

        $text = array_shift(self::$queue) ?? 'FAKE_REPLY: '.mb_substr($last, 0, 80);
        $emitted = '';

        foreach (preg_split('/(?<=\s)/u', $text) ?: [] as $piece) {
            if ($piece === '') {
                continue;
            }

            $emitted .= $piece;

            if ($onDelta($piece) === false) {
                break;
            }
        }

        return new AiResult($emitted, max(1, intdiv(mb_strlen($last), 4)), max(1, intdiv(mb_strlen($emitted), 4)), 'fake-1', 'end_turn');
    }
}
