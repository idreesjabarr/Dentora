<?php

namespace App\Http\Controllers\Api\V1\Community;

use App\Http\Controllers\Controller;
use App\Http\Requests\Community\UpdateCommentRequest;
use App\Http\Resources\CommentResource;
use App\Models\Comment;
use App\Services\CommunityService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CommentController extends Controller
{
    public function __construct(private readonly CommunityService $community) {}

    public function update(UpdateCommentRequest $request, Comment $comment): JsonResponse
    {
        $updated = $this->community->updateComment($request->user(), $comment, $request->validated());

        return ApiResponse::success(new CommentResource($updated), 'Comment updated.');
    }

    public function destroy(Request $request, Comment $comment): JsonResponse
    {
        $this->community->deleteComment($request->user(), $comment);

        return ApiResponse::success(null, 'Comment deleted.');
    }
}
