<?php

namespace App\Http\Controllers\Api\V1\Ai;

use App\Http\Controllers\Controller;
use App\Models\AiStudyItem;
use App\Services\Ai\AiStudyService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StudyController extends Controller
{
    public function __construct(private readonly AiStudyService $study) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate(['type' => ['nullable', Rule::in(AiStudyService::TYPES)]]);

        $items = AiStudyItem::query()
            ->where('user_id', $request->user()->id)
            ->when($filters['type'] ?? null, fn ($q, $type) => $q->where('type', $type))
            ->orderByDesc('id')
            ->limit(60)
            ->get()
            ->map(fn (AiStudyItem $i) => $this->present($i, false));

        return ApiResponse::success($items);
    }

    public function generate(Request $request, string $type): JsonResponse
    {
        abort_unless(in_array($type, AiStudyService::TYPES, true), 404);

        $max = (int) config('ai.limits.max_study_input_chars');
        $langs = Rule::in(config('ai.languages'));

        $rules = match ($type) {
            'summary' => ['topic' => ['required_without:text', 'nullable', 'string', 'max:200'], 'text' => ['nullable', 'string', 'max:'.$max]],
            'quiz' => ['topic' => ['required', 'string', 'max:200'], 'text' => ['nullable', 'string', 'max:'.$max], 'count' => ['nullable', 'integer', 'between:3,15'], 'difficulty' => ['nullable', Rule::in(['easy', 'medium', 'hard'])]],
            'flashcards' => ['topic' => ['required', 'string', 'max:200'], 'text' => ['nullable', 'string', 'max:'.$max], 'count' => ['nullable', 'integer', 'between:5,40']],
            'plan' => ['topic' => ['required', 'string', 'max:200'], 'days' => ['nullable', 'integer', 'between:1,30'], 'minutes_per_day' => ['nullable', 'integer', 'between:15,480']],
            'explain' => ['concept' => ['required', 'string', 'max:200'], 'compare_with' => ['nullable', 'string', 'max:200']],
            'translate' => ['text' => ['required', 'string', 'max:'.$max], 'target_language' => ['required', $langs]],
        };

        $data = $request->validate($rules + ['language' => ['nullable', $langs]]);
        $data += ['count' => $type === 'flashcards' ? 12 : 8, 'difficulty' => 'medium', 'days' => 7, 'minutes_per_day' => 60];

        $item = $this->study->generate($request->user(), $type, $data, $request->input('language'));

        return ApiResponse::success($this->present($item), null, 201);
    }

    public function show(Request $request, int $item): JsonResponse
    {
        return ApiResponse::success($this->present($this->owned($request, $item)));
    }

    /** Save study progress (known flashcards, completed plan tasks, last quiz score). */
    public function update(Request $request, int $item): JsonResponse
    {
        $model = $this->owned($request, $item);
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:200'],
            'progress' => ['nullable', 'array'],
            'progress.known' => ['nullable', 'array', 'max:60'],
            'progress.known.*' => ['integer', 'min:0', 'max:200'],
            'progress.done' => ['nullable', 'array', 'max:300'],
            'progress.done.*' => ['string', 'max:20'],
            'progress.last_score' => ['nullable', 'integer', 'between:0,100'],
        ]);

        $payload = $model->payload;

        if (isset($data['progress'])) {
            $payload['progress'] = array_intersect_key($data['progress'], array_flip(['known', 'done', 'last_score']));
        }

        $model->update(array_filter(['title' => $data['title'] ?? null]) + ['payload' => $payload]);

        return ApiResponse::success($this->present($model->fresh()));
    }

    public function destroy(Request $request, int $item): JsonResponse
    {
        $this->owned($request, $item)->delete();

        return ApiResponse::success(null, 'Study item deleted.');
    }

    private function owned(Request $request, int $id): AiStudyItem
    {
        return AiStudyItem::query()->where('user_id', $request->user()->id)->findOrFail($id);
    }

    private function present(AiStudyItem $item, bool $withPayload = true): array
    {
        $out = [
            'id' => $item->id,
            'type' => $item->type,
            'title' => $item->title,
            'topic' => $item->topic,
            'language' => $item->language,
            'created_at' => $item->created_at?->toIso8601String(),
        ];

        if ($withPayload) {
            $out['payload'] = $item->payload;
        }

        return $out;
    }
}
