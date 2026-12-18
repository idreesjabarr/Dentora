<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Http\Requests\Clinical\StoreCaseCommentRequest;
use App\Http\Resources\ClinicalCaseCommentResource;
use App\Models\ClinicalCase;
use App\Models\ClinicalCaseComment;
use App\Services\ClinicalCaseService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CaseCommentController extends Controller
{
    public function __construct(private readonly ClinicalCaseService $cases) {}

    public function index(Request $request, ClinicalCase $case): JsonResponse
    {
        $found = $this->cases->findForUser($request->user(), $case->id);

        $filters = $request->validate([
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->cases->listComments($request->user(), $found, $filters);

        return ApiResponse::success(
            ClinicalCaseCommentResource::collection($paginator->items()),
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

    public function store(StoreCaseCommentRequest $request, ClinicalCase $case): JsonResponse
    {
        $found = $this->cases->findForUser($request->user(), $case->id);
        $comment = $this->cases->createComment($request->user(), $found, $request->validated());

        return ApiResponse::success(new ClinicalCaseCommentResource($comment), 'Comment posted.', 201);
    }

    public function update(Request $request, ClinicalCaseComment $comment): JsonResponse
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
        ]);

        $updated = $this->cases->updateComment($request->user(), $comment, $data);

        return ApiResponse::success(new ClinicalCaseCommentResource($updated), 'Comment updated.');
    }

    public function destroy(Request $request, ClinicalCaseComment $comment): JsonResponse
    {
        $this->cases->deleteComment($request->user(), $comment);

        return ApiResponse::success(null, 'Comment deleted.');
    }
}
