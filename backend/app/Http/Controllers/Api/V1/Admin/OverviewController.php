<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Services\AdminService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class OverviewController extends Controller
{
    public function __construct(private readonly AdminService $admin) {}

    public function index(): JsonResponse
    {
        return ApiResponse::success($this->admin->overview());
    }
}
