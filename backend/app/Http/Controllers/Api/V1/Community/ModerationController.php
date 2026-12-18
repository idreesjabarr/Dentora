<?php

namespace App\Http\Controllers\Api\V1\Community;

use App\Http\Controllers\Controller;
use App\Http\Requests\Community\ModerationStatusRequest;
use App\Http\Requests\Community\UpdateReportRequest;
use App\Http\Resources\CommentResource;
use App\Http\Resources\ContentReportResource;
use App\Http\Resources\ModerationActionResource;
use App\Http\Resources\PostResource;
use App\Models\Comment;
use App\Models\ContentReport;
use App\Models\Post;
use App\Services\CommunityService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ModerationController extends Controller
{
    public function __construct(private readonly CommunityService $community) {}

    public function reports(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', 'string', 'in:open,reviewed,dismissed,actioned'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->community->reports($filters);

        return ApiResponse::success(
            ContentReportResource::collection($paginator->items()),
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

    public function updateReport(UpdateReportRequest $request, ContentReport $report): JsonResponse
    {
        $updated = $this->community->updateReport($request->user(), $report, $request->validated('status'), $request->validated('resolution_note'));

        return ApiResponse::success(new ContentReportResource($updated), 'Report updated.');
    }

    public function hidePost(ModerationStatusRequest $request, Post $post): JsonResponse
    {
        $updated = $this->community->setPostStatus($request->user(), $post, 'hidden', $request->validated('reason'), $request->validated('report_id'));

        return ApiResponse::success(new PostResource($updated), 'Post hidden.');
    }

    public function restorePost(ModerationStatusRequest $request, Post $post): JsonResponse
    {
        $updated = $this->community->setPostStatus($request->user(), $post, 'published', $request->validated('reason'), $request->validated('report_id'));

        return ApiResponse::success(new PostResource($updated), 'Post restored.');
    }

    public function hideComment(ModerationStatusRequest $request, Comment $comment): JsonResponse
    {
        $updated = $this->community->setCommentStatus($request->user(), $comment, 'hidden', $request->validated('reason'), $request->validated('report_id'));

        return ApiResponse::success(new CommentResource($updated), 'Comment hidden.');
    }

    public function restoreComment(ModerationStatusRequest $request, Comment $comment): JsonResponse
    {
        $updated = $this->community->setCommentStatus($request->user(), $comment, 'published', $request->validated('reason'), $request->validated('report_id'));

        return ApiResponse::success(new CommentResource($updated), 'Comment restored.');
    }

    public function actions(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'action' => ['nullable', 'string', 'max:50'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->community->actions($filters);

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
