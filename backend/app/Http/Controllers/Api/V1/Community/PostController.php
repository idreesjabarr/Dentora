<?php

namespace App\Http\Controllers\Api\V1\Community;

use App\Http\Controllers\Controller;
use App\Http\Requests\Community\StoreCommentRequest;
use App\Http\Requests\Community\StorePostRequest;
use App\Http\Requests\Community\UpdatePostRequest;
use App\Http\Requests\Community\UploadPostImageRequest;
use App\Http\Resources\CommentResource;
use App\Http\Resources\PostResource;
use App\Models\Post;
use App\Services\CommunityService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PostController extends Controller
{
    public function __construct(private readonly CommunityService $community) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'category' => ['nullable', 'string', 'max:60'],
            'sort' => ['nullable', 'string', 'in:latest,popular'],
            'status' => ['nullable', 'string', 'in:published,hidden'],
            'include_hidden' => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->community->listPosts($request->user(), $filters);

        return ApiResponse::success(
            PostResource::collection($paginator->items()),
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

    public function show(Request $request, int $post): JsonResponse
    {
        $found = $this->community->findPostForUser($request->user(), $post);

        return ApiResponse::success(new PostResource($found));
    }

    public function store(StorePostRequest $request): JsonResponse
    {
        $created = $this->community->createPost($request->user(), $request->validated(), $request->file('image'));

        return ApiResponse::success(new PostResource($created), 'Post published.', 201);
    }

    public function update(UpdatePostRequest $request, Post $post): JsonResponse
    {
        $updated = $this->community->updatePost($request->user(), $post, $request->validated());

        return ApiResponse::success(new PostResource($updated), 'Post updated.');
    }

    public function uploadImage(UploadPostImageRequest $request, Post $post): JsonResponse
    {
        $updated = $this->community->updatePostImage($request->user(), $post, $request->file('image'));

        return ApiResponse::success(new PostResource($updated), 'Post image updated.');
    }

    public function removeImage(Request $request, Post $post): JsonResponse
    {
        $updated = $this->community->removePostImage($request->user(), $post);

        return ApiResponse::success(new PostResource($updated), 'Post image removed.');
    }

    public function destroy(Request $request, Post $post): JsonResponse
    {
        $this->community->deletePost($request->user(), $post);

        return ApiResponse::success(null, 'Post deleted.');
    }

    public function like(Request $request, Post $post): JsonResponse
    {
        return ApiResponse::success($this->community->like($request->user(), $post));
    }

    public function unlike(Request $request, Post $post): JsonResponse
    {
        return ApiResponse::success($this->community->unlike($request->user(), $post));
    }

    public function comments(Request $request, Post $post): JsonResponse
    {
        $found = $this->community->findPostForUser($request->user(), $post->id);

        $filters = $request->validate([
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->community->listComments($request->user(), $found, $filters);

        return ApiResponse::success(
            CommentResource::collection($paginator->items()),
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

    public function storeComment(StoreCommentRequest $request, Post $post): JsonResponse
    {
        $found = $this->community->findPostForUser($request->user(), $post->id);
        $comment = $this->community->createComment($request->user(), $found, $request->validated());

        return ApiResponse::success(new CommentResource($comment), 'Comment posted.', 201);
    }
}
