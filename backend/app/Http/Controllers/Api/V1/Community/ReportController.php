<?php

namespace App\Http\Controllers\Api\V1\Community;

use App\Http\Controllers\Controller;
use App\Http\Requests\Community\ReportContentRequest;
use App\Models\CommunityCategory;
use App\Services\CommunityService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class ReportController extends Controller
{
    public function __construct(private readonly CommunityService $community) {}

    public function categories(): JsonResponse
    {
        $categories = CommunityCategory::orderBy('position')->orderBy('id')->get()->map(fn (CommunityCategory $category) => [
            'id' => $category->id,
            'slug' => $category->slug,
            'name' => $category->nameFor(),
        ]);

        return ApiResponse::success($categories);
    }

    public function store(ReportContentRequest $request): JsonResponse
    {
        $report = $this->community->report($request->user(), $request->validated());

        return ApiResponse::success([
            'id' => $report->id,
            'status' => $report->status,
            'createdAt' => $report->created_at?->toISOString(),
        ], 'Report submitted. Thank you for helping keep the community safe.', 201);
    }
}
