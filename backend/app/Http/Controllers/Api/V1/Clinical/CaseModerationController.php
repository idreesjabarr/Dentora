<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Http\Resources\ClinicalCaseCommentResource;
use App\Http\Resources\ClinicalCaseReportResource;
use App\Http\Resources\ModerationActionResource;
use App\Models\ClinicalCaseComment;
use App\Models\ClinicalCaseReport;
use App\Services\ClinicalCaseWorkflowService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CaseModerationController extends Controller
{
    public function __construct(private readonly ClinicalCaseWorkflowService $workflow) {}

    public function reports(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', 'string', 'in:open,reviewed,dismissed,actioned'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->workflow->reports($filters);

        return ApiResponse::success(
            ClinicalCaseReportResource::collection($paginator->items()),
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

    public function updateReport(Request $request, ClinicalCaseReport $report): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', 'string', 'in:reviewed,dismissed,actioned'],
            'resolution_note' => ['nullable', 'string', 'max:2000'],
        ]);

        $updated = $this->workflow->updateReport($request->user(), $report, $data['status'], $data['resolution_note'] ?? null);

        return ApiResponse::success(new ClinicalCaseReportResource($updated), 'Report updated.');
    }

    public function commentAction(Request $request, ClinicalCaseComment $comment, string $action): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:500'],
            'report_id' => ['nullable', 'integer'],
        ]);

        $updated = $this->workflow->setCommentStatus($request->user(), $comment, $action, $data['reason'] ?? null, $data['report_id'] ?? null);

        return ApiResponse::success(new ClinicalCaseCommentResource($updated), 'Moderation action recorded.');
    }

    public function actions(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'action' => ['nullable', 'string', 'max:60'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->workflow->moderationActions($filters);

        return ApiResponse::success(
            ModerationActionResource::collection($paginator->items()),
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
}
