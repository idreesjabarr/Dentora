<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Http\Resources\ClinicalCaseResource;
use App\Models\ClinicalCase;
use App\Services\ClinicalCaseService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CaseBookmarkController extends Controller
{
    public function __construct(private readonly ClinicalCaseService $cases) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'specialty' => ['nullable', 'string', 'max:80'],
            'q' => ['nullable', 'string', 'max:160'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->cases->listBookmarks($request->user(), $filters);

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

    public function store(Request $request, ClinicalCase $case): JsonResponse
    {
        return ApiResponse::success($this->cases->bookmark($request->user(), $case), 'Case saved.');
    }

    public function destroy(Request $request, ClinicalCase $case): JsonResponse
    {
        return ApiResponse::success($this->cases->unbookmark($request->user(), $case), 'Case removed from saved.');
    }

    public function recentlyViewed(Request $request): JsonResponse
    {
        $limit = min((int) $request->query('limit', 6), 20);
        $items = $this->cases->recentlyViewed($request->user(), $limit);

        return ApiResponse::success(ClinicalCaseResource::collection($items));
    }
}
