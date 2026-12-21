<?php

namespace App\Http\Controllers\Api\V1\Ai;

use App\Http\Controllers\Controller;
use App\Models\AiConversation;
use App\Services\Ai\AiChatService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ConversationController extends Controller
{
    public function __construct(private readonly AiChatService $chat) {}

    public function index(Request $request): JsonResponse
    {
        $items = AiConversation::query()
            ->where('user_id', $request->user()->id)
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->map(fn (AiConversation $c) => $this->present($c));

        return ApiResponse::success($items);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:160'],
            'language' => ['nullable', Rule::in(config('ai.languages'))],
        ]);

        $conversation = $this->chat->createConversation($request->user(), $data['title'] ?? null, $data['language'] ?? null);

        return ApiResponse::success($this->present($conversation), null, 201);
    }

    public function show(Request $request, int $conversation): JsonResponse
    {
        $model = $this->owned($request, $conversation);

        return ApiResponse::success($this->present($model) + [
            'messages' => $model->messages->map(fn ($m) => $this->chat->present($m))->values(),
        ]);
    }

    public function update(Request $request, int $conversation): JsonResponse
    {
        $model = $this->owned($request, $conversation);
        $data = $request->validate(['title' => ['required', 'string', 'min:1', 'max:160']]);
        $model->update(['title' => trim($data['title'])]);

        return ApiResponse::success($this->present($model));
    }

    public function destroy(Request $request, int $conversation): JsonResponse
    {
        $this->owned($request, $conversation)->delete();

        return ApiResponse::success(null, 'Conversation deleted.');
    }

    public function destroyAll(Request $request): JsonResponse
    {
        $request->validate(['confirm' => ['required', 'accepted']]);
        $count = AiConversation::where('user_id', $request->user()->id)->delete();

        return ApiResponse::success(['deleted' => $count], 'All conversations deleted.');
    }

    private function owned(Request $request, int $id): AiConversation
    {
        return AiConversation::query()->where('user_id', $request->user()->id)->findOrFail($id);
    }

    private function present(AiConversation $c): array
    {
        return [
            'id' => $c->id,
            'title' => $c->title,
            'language' => $c->language,
            'last_message_at' => $c->last_message_at?->toIso8601String(),
            'created_at' => $c->created_at?->toIso8601String(),
        ];
    }
}
