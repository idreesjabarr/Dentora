<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Services\AdminService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class RolesController extends Controller
{
    public function __construct(private readonly AdminService $admin) {}

    public function index(): JsonResponse
    {
        $roles = $this->admin->rolesWithPermissions()->map(fn ($role) => [
            'id' => $role->id,
            'slug' => $role->slug,
            'name' => $role->name,
            'description' => $role->description,
            'isAdministrative' => $role->is_administrative,
            'permissions' => $role->permissions->map(fn ($p) => ['slug' => $p->slug, 'name' => $p->name])->values(),
        ]);

        return ApiResponse::success($roles);
    }
}
