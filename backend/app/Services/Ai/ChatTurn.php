<?php

namespace App\Services\Ai;

use App\Models\AiConversation;
use App\Models\AiMessage;
use App\Models\User;

/** State of one prepared question/answer turn (validated, user message stored, prompt built). */
final class ChatTurn
{
    /**
     * @param  array<int, array{id: string, document_id: int, title: string, position: int, content: string, excerpt: string}>  $sources
     */
    public function __construct(
        public readonly AiConversation $conversation,
        public readonly User $user,
        public readonly AiMessage $userMessage,
        public readonly AiRequest $request,
        public readonly array $sources,
        public readonly string $language,
        public readonly bool $privacyWarning,
    ) {}
}
