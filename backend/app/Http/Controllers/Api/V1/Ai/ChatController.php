<?php

namespace App\Http\Controllers\Api\V1\Ai;

use App\Http\Controllers\Controller;
use App\Models\AiConversation;
use App\Services\Ai\AiChatService;
use App\Services\Ai\AiException;
use App\Services\Ai\ChatTurn;
use App\Services\Ai\KnowledgeBase;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ChatController extends Controller
{
    public function __construct(
        private readonly AiChatService $chat,
        private readonly KnowledgeBase $knowledge,
    ) {}

    /** Send a question and receive the complete answer. */
    public function send(Request $request, int $conversation): JsonResponse
    {
        $data = $request->validate([
            'text' => ['required', 'string'],
            'language' => ['nullable', Rule::in(config('ai.languages'))],
        ]);

        $turn = $this->chat->startTurn($this->owned($request, $conversation), $request->user(), $data['text'], $data['language'] ?? null);

        return $this->answer($turn, $this->chat->complete($turn));
    }

    /** Answer the latest question again (retry after an error or "regenerate"). */
    public function regenerate(Request $request, int $conversation): JsonResponse
    {
        $data = $request->validate(['language' => ['nullable', Rule::in(config('ai.languages'))]]);
        $turn = $this->chat->startTurn($this->owned($request, $conversation), $request->user(), null, $data['language'] ?? null);

        return $this->answer($turn, $this->chat->complete($turn));
    }

    /** Server-sent events: meta, delta*, done | error. "text" omitted = regenerate. */
    public function stream(Request $request, int $conversation): StreamedResponse
    {
        $data = $request->validate([
            'text' => ['nullable', 'string'],
            'language' => ['nullable', Rule::in(config('ai.languages'))],
        ]);

        $turn = $this->chat->startTurn($this->owned($request, $conversation), $request->user(), $data['text'] ?? null, $data['language'] ?? null);

        return response()->stream(function () use ($turn) {
            ignore_user_abort(true);

            $send = function (string $event, array $payload): void {
                echo 'event: '.$event."\n".'data: '.json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)."\n\n";

                if (ob_get_level() > 0) {
                    @ob_flush();
                }

                flush();
            };

            $send('meta', [
                'user_message' => $this->chat->present($turn->userMessage),
                'sources' => $this->knowledge->publicSources($turn->sources),
                'privacy_warning' => $turn->privacyWarning,
            ]);

            try {
                $assistant = $this->chat->streamTurn($turn, function (string $piece) use ($send) {
                    $send('delta', ['t' => $piece]);

                    return ! connection_aborted();
                });

                $send('done', ['message' => $this->chat->present($assistant)]);
            } catch (AiException $e) {
                $send('error', ['code' => $e->errorCode, 'message' => $e->getMessage()]);
            }
        }, 200, [
            'Content-Type' => 'text/event-stream; charset=UTF-8',
            'Cache-Control' => 'no-cache, no-transform',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    private function answer(ChatTurn $turn, $assistant): JsonResponse
    {
        return ApiResponse::success([
            'user_message' => $this->chat->present($turn->userMessage),
            'assistant_message' => $this->chat->present($assistant),
            'conversation' => [
                'id' => $turn->conversation->id,
                'title' => $turn->conversation->title,
                'last_message_at' => $turn->conversation->last_message_at?->toIso8601String(),
            ],
            'privacy_warning' => $turn->privacyWarning,
        ]);
    }

    private function owned(Request $request, int $id): AiConversation
    {
        return AiConversation::query()->where('user_id', $request->user()->id)->findOrFail($id);
    }
}
