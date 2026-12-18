<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Http\Resources\ClinicalCaseDetailResource;
use App\Http\Resources\ClinicalCaseResource;
use App\Services\ClinicalCaseService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CaseLibraryController extends Controller
{
    public function __construct(private readonly ClinicalCaseService $cases) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:160'],
            'specialty' => ['nullable', 'string', 'max:80'],
            'category' => ['nullable', 'string', 'max:80'],
            'difficulty' => ['nullable', 'string', 'in:beginner,intermediate,advanced'],
            'language' => ['nullable', 'string', 'in:ku,ar,en'],
            'tag' => ['nullable', 'string', 'max:80'],
            'author' => ['nullable', 'string', 'max:120'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'status' => ['nullable', 'string', 'in:draft,submitted,under_review,revision_requested,approved,published,rejected,archived'],
            'sort' => ['nullable', 'string', 'in:latest,popular,oldest,discussed'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->cases->listPublished($filters, $request->user());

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

    public function featured(Request $request): JsonResponse
    {
        $limit = min((int) $request->query('limit', 6), 12);

        return ApiResponse::success(ClinicalCaseResource::collection($this->cases->featured($limit)));
    }

    public function popular(Request $request): JsonResponse
    {
        $limit = min((int) $request->query('limit', 6), 12);

        return ApiResponse::success(ClinicalCaseResource::collection($this->cases->popular($limit)));
    }

    public function recent(Request $request): JsonResponse
    {
        $limit = min((int) $request->query('limit', 6), 12);

        return ApiResponse::success(ClinicalCaseResource::collection($this->cases->recent($limit)));
    }

    public function specialties(): JsonResponse
    {
        return ApiResponse::success($this->cases->listSpecialties());
    }

    public function categories(): JsonResponse
    {
        return ApiResponse::success($this->cases->listCategories());
    }

    public function tags(): JsonResponse
    {
        return ApiResponse::success($this->cases->listTags());
    }

    public function show(Request $request, int $case): JsonResponse
    {
        $found = $this->cases->findForUser($request->user(), $case);

        return ApiResponse::success(new ClinicalCaseDetailResource($found));
    }

    public function recordView(Request $request, int $case): JsonResponse
    {
        $found = $this->cases->findForUser($request->user(), $case);

        if (! $found->isPublished()) {
            return ApiResponse::success(['viewsCount' => (int) $found->views_count]);
        }

        $count = $this->cases->recordView($request->user(), $found, (string) $request->ip());

        return ApiResponse::success(['viewsCount' => $count]);
    }
}
