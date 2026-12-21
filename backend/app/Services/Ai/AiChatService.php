<?php

namespace App\Services\Ai;

use App\Models\AiConversation;
use App\Models\AiMessage;
use App\Models\User;

class AiChatService
{
    public function __construct(
        private readonly AiManager $manager,
        private readonly PromptBuilder $prompts,
        private readonly KnowledgeBase $knowledge,
        private readonly AiUsageService $usage,
    ) {}

    public function resolveLanguage(?string $requested, User $user): string
    {
        $allowed = (array) config('ai.languages');

        if ($requested && in_array($requested, $allowed, true)) {
            return $requested;
        }

        $preferred = $user->languagePreference?->locale;

        return in_array($preferred, $allowed, true) ? $preferred : (string) config('ai.default_language');
    }

    /** @throws AiException */
    public function assertAvailable(): void
    {
        if (! AiSettings::get('enabled')) {
            throw new AiException('AI_DISABLED', 'The AI assistant is currently turned off.', 503);
        }

        if (! $this->manager->isConfigured()) {
            throw new AiException('AI_NOT_CONFIGURED', 'The AI assistant has not been configured yet.', 503);
        }
    }

    /** @throws AiException */
    public function createConversation(User $user, ?string $title, ?string $language): AiConversation
    {
        if (AiConversation::where('user_id', $user->id)->count() >= (int) config('ai.limits.max_conversations')) {
            throw new AiException('AI_CONVERSATION_LIMIT', 'You have too many saved conversations. Delete some old ones first.', 422);
        }

        return AiConversation::create([
            'user_id' => $user->id,
            'title' => $title ? TextTools::limit(trim($title), 160) : null,
            'language' => $language,
            'last_message_at' => now(),
        ]);
    }

    /**
     * Validate and prepare a turn. When $text is null the latest user message is answered again
     * (retry/regenerate). Failures here happen before any model call.
     *
     * @throws AiException
     */
    public function startTurn(AiConversation $conversation, User $user, ?string $text, ?string $requestedLanguage): ChatTurn
    {
        $this->assertAvailable();
        $this->usage->assertWithinLimits($user);

        $language = $this->resolveLanguage($requestedLanguage, $user);

        if ($text !== null) {
            $text = trim(TextTools::clean($text));

            if ($text === '') {
                throw new AiException('AI_EMPTY_MESSAGE', 'Write a question first.', 422);
            }

            if (mb_strlen($text) > (int) config('ai.limits.max_input_chars')) {
                throw new AiException('AI_MESSAGE_TOO_LONG', 'Your message is too long. Please shorten it.', 422);
            }

            $userMessage = AiMessage::create([
                'conversation_id' => $conversation->id,
                'role' => 'user',
                'content' => $text,
            ]);
        } else {
            $last = $conversation->messages()->reorder('id', 'desc')->first();

            if ($last && $last->role === 'assistant') {
                $last->delete();
                $last = $conversation->messages()->reorder('id', 'desc')->first();
            }

            if (! $last || $last->role !== 'user') {
                throw new AiException('AI_NOTHING_TO_RETRY', 'There is no question to answer again.', 422);
            }

            $userMessage = $last;
            $text = $userMessage->content;
        }

        $privacyWarning = $this->looksLikePersonalData($text);
        $sources = $this->knowledge->search($text, $user);
        $history = $this->history($conversation);

        $request = new AiRequest(
            system: $this->prompts->chatSystem($user, $language, $sources, $privacyWarning),
            messages: $history,
            maxTokens: (int) config('ai.limits.max_output_tokens'),
            temperature: 0.3,
            modelOverride: $this->manager->modelOverride(),
        );

        if ($conversation->title === null) {
            $conversation->title = TextTools::limit(preg_replace('/\s+/u', ' ', $text) ?? $text, 60);
        }

        $conversation->language = $language;
        $conversation->last_message_at = now();
        $conversation->save();

        return new ChatTurn($conversation, $user, $userMessage, $request, $sources, $language, $privacyWarning);
    }

    /** @throws AiException */
    public function complete(ChatTurn $turn): AiMessage
    {
        $provider = $this->manager->provider();
        $started = microtime(true);

        try {
            $result = $provider->complete($turn->request);
        } catch (AiException $e) {
            $this->usage->record($turn->user, 'chat', $provider, null, 'error', $e->errorCode, $this->elapsed($started));
            throw $e;
        }

        return $this->finish($turn, $provider, $result, 'ok', $started);
    }

    /**
     * Stream the answer through $onDelta (return false from it to stop). The final message is
     * stored, as "stopped" with the partial text when generation was halted.
     *
     * @param  callable(string): (bool|void)  $onDelta
     *
     * @throws AiException
     */
    public function streamTurn(ChatTurn $turn, callable $onDelta): AiMessage
    {
        $provider = $this->manager->provider();
        $started = microtime(true);
        $halted = false;
        $buffer = '';

        try {
            $result = $provider->stream($turn->request, function (string $piece) use ($onDelta, &$halted, &$buffer) {
                $buffer .= $piece;

                if ($onDelta($piece) === false) {
                    $halted = true;

                    return false;
                }

                return true;
            });
        } catch (AiException $e) {
            if ($buffer !== '') {
                return $this->finish($turn, $provider, new AiResult($buffer, 0, max(1, intdiv(mb_strlen($buffer), 4)), $provider->model()), 'stopped', $started);
            }

            $this->usage->record($turn->user, 'chat', $provider, null, 'error', $e->errorCode, $this->elapsed($started));
            throw $e;
        }

        return $this->finish($turn, $provider, $result, $halted ? 'stopped' : 'ok', $started);
    }

    /** @return array<string, mixed> */
    public function present(AiMessage $message): array
    {
        return [
            'id' => $message->id,
            'role' => $message->role,
            'content' => $message->content,
            'status' => $message->status,
            'sources' => $message->sources ?? [],
            'grounded' => ! empty($message->sources),
            'created_at' => $message->created_at?->toIso8601String(),
        ];
    }

    private function finish(ChatTurn $turn, AiProvider $provider, AiResult $result, string $status, float $started): AiMessage
    {
        $assistant = AiMessage::create([
            'conversation_id' => $turn->conversation->id,
            'role' => 'assistant',
            'content' => $result->text,
            'status' => $status,
            'sources' => $this->knowledge->publicSources($turn->sources),
            'model' => $result->model ?: $provider->model(),
            'input_tokens' => $result->inputTokens,
            'output_tokens' => $result->outputTokens,
        ]);

        $turn->conversation->forceFill(['last_message_at' => now()])->save();
        $this->usage->record($turn->user, 'chat', $provider, $result, $status, null, $this->elapsed($started));

        return $assistant;
    }

    /** @return array<int, array{role: string, content: string}> */
    private function history(AiConversation $conversation): array
    {
        $limit = (int) config('ai.limits.max_history_messages');

        $messages = $conversation->messages()
            ->reorder('id', 'desc')
            ->limit($limit)
            ->get()
            ->reverse()
            ->map(fn (AiMessage $m) => ['role' => $m->role, 'content' => $m->content])
            ->values()
            ->all();

        // Providers require the conversation to start with a user message.
        while ($messages !== [] && $messages[0]['role'] !== 'user') {
            array_shift($messages);
        }

        return $messages;
    }

    private function looksLikePersonalData(string $text): bool
    {
        return (bool) preg_match('/[\w.+-]+@[\w-]+\.[\w.-]+|(?:\+?\d[\d\s().-]{8,}\d)/u', $text);
    }

    private function elapsed(float $started): int
    {
        return (int) round((microtime(true) - $started) * 1000);
    }
}
