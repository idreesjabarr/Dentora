<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Http\Requests\Clinical\AssignReviewerRequest;
use App\Http\Requests\Clinical\ReviewActionRequest;
use App\Http\Resources\ClinicalCaseDetailResource;
use App\Http\Resources\ClinicalCaseResource;
use App\Models\ClinicalCase;
use App\Services\ClinicalCaseWorkflowService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CaseReviewController extends Controller
{
    public function __construct(private readonly ClinicalCaseWorkflowService $workflow) {}

    public function queue(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', 'string', 'max:30'],
            'specialty' => ['nullable', 'string', 'max:80'],
            'assigned' => ['nullable', 'string', 'in:me,any'],
            'q' => ['nullable', 'string', 'max:160'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->workflow->queue($request->user(), $filters);

        return ApiResponse::success(
            ClinicalCaseResource::collection($paginator->items()),
            null,
            200,
            [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ]
        );
    }

    public function stats(Request $request): JsonResponse
    {
        return ApiResponse::success($this->workflow->reviewStats($request->user()));
    }

    public function show(Request $request, int $case): JsonResponse
    {
        $found = $this->workflow->findForReview($request->user(), $case);
        $detail = (new ClinicalCaseDetailResource($found))->resolve($request);
        $detail['reviewHistory'] = $this->workflow->history($request->user(), $found);
        $detail['assignedReviewers'] = $found->reviewers->map(fn ($u) => ['id' => $u->id, 'name' => $u->name, 'email' => $u->email])->values()->all();

        return ApiResponse::success($detail);
    }

    public function start(Request $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->startReview($request->user(), $case);

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Review started.');
    }

    public function requestRevision(ReviewActionRequest $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->requestRevision($request->user(), $case, $request->validated('comment') ?? $request->validated('reason'));

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Revision requested.');
    }

    public function approve(ReviewActionRequest $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->approve($request->user(), $case, $request->validated('comment'));

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Case approved.');
    }

    public function reject(ReviewActionRequest $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->reject($request->user(), $case, $request->validated('reason') ?? $request->validated('comment'));

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Case rejected.');
    }

    public function publish(Request $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->publish($request->user(), $case);

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Case published.');
    }

    public function unpublish(Request $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->unpublish($request->user(), $case);

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Case unpublished.');
    }

    public function note(ReviewActionRequest $request, ClinicalCase $case): JsonResponse
    {
        $note = $this->workflow->addNote($request->user(), $case, $request->validated('comment'));

        return ApiResponse::success([
            'id' => $note->id,
            'action' => $note->action,
            'comment' => $note->comment,
            'isInternal' => $note->is_internal,
            'createdAt' => $note->created_at?->toISOString(),
        ], 'Note saved.', 201);
    }

    public function assign(AssignReviewerRequest $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->assignReviewer($request->user(), $case, (int) $request->validated('reviewer_id'));

        return ApiResponse::success([
            'assignedReviewers' => $updated->reviewers()->get()->map(fn ($u) => ['id' => $u->id, 'name' => $u->name])->values()->all(),
        ], 'Reviewer assigned.');
    }

    public function history(Request $request, ClinicalCase $case): JsonResponse
    {
        return ApiResponse::success($this->workflow->history($request->user(), $case));
    }
}
