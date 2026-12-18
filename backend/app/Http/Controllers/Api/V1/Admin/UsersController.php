<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateUserRoleRequest;
use App\Http\Requests\Admin\UpdateUserStatusRequest;
use App\Http\Requests\Admin\UpdateVerificationRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\AdminService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UsersController extends Controller
{
    public function __construct(private readonly AdminService $admin) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'role' => ['nullable', 'string', 'max:50'],
            'account_type' => ['nullable', 'string', 'max:30'],
            'status' => ['nullable', 'string', 'max:20'],
            'verification_status' => ['nullable', 'string', 'max:20'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->admin->listUsers($filters);

        return ApiResponse::success(
            UserResource::collection($paginator->items()),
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

    public function updateRole(UpdateUserRoleRequest $request, User $user): JsonResponse
    {
        $updated = $this->admin->updateRole($request->user(), $user, $request->validated('role'));

        return ApiResponse::success(new UserResource($updated), 'User role updated.');
    }

    public function updateVerification(UpdateVerificationRequest $request, User $user): JsonResponse
    {
        $data = $request->validated();
        $updated = $this->admin->updateVerification($request->user(), $user, $data['decision'], $data['note'] ?? null);

        return ApiResponse::success(new UserResource($updated), 'Verification status updated.');
    }

    public function updateStatus(UpdateUserStatusRequest $request, User $user): JsonResponse
    {
        $updated = $this->admin->updateStatus($request->user(), $user, $request->validated('status'));

        return ApiResponse::success(new UserResource($updated), 'User status updated.');
    }

    public function verifications(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', 'string', 'in:unverified,pending,verified,rejected'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->admin->listVerifications($filters);

        return ApiResponse::success(
            UserResource::collection($paginator->items()),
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
