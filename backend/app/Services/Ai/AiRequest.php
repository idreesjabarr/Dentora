<?php

namespace App\Services\Ai;

final class AiRequest
{
    /**
     * @param  array<int, array{role: string, content: string}>  $messages
     */
    public function __construct(
        public readonly string $system,
        public readonly array $messages,
        public readonly int $maxTokens = 1200,
        public readonly float $temperature = 0.3,
        public readonly ?string $modelOverride = null,
    ) {}
}
