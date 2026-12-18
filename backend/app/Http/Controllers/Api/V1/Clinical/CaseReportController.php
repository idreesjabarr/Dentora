<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Http\Requests\Clinical\ReportCaseContentRequest;
use App\Services\ClinicalCaseService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class CaseReportController extends Controller
{
    public function __construct(private readonly ClinicalCaseService $cases) {}

    public function store(ReportCaseContentRequest $request): JsonResponse
    {
        $report = $this->cases->reportContent($request->user(), $request->validated());

        return ApiResponse::success([
            'id' => $report->id,
            'status' => $report->status,
        ], 'Thank you. Our moderation team will review this report.', 201);
    }
}
