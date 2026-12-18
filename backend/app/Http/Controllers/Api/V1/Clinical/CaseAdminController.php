<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Http\Requests\Clinical\CaseModerationRequest;
use App\Http\Resources\ClinicalCaseImageResource;
use App\Http\Resources\ClinicalCaseResource;
use App\Models\ClinicalCase;
use App\Models\ClinicalCaseImage;
use App\Models\Permission;
use App\Models\User;
use App\Services\ClinicalCaseAdminService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CaseAdminController extends Controller
{
    public function __construct(private readonly ClinicalCaseAdminService $admin) {}

    public function stats(): JsonResponse
    {
        return ApiResponse::success($this->admin->stats());
    }

    public function cases(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', 'string', Rule::in(ClinicalCase::STATUSES)],
            'specialty' => ['nullable', 'string', 'max:80'],
            'author' => ['nullable', 'string', 'max:120'],
            'featured' => ['nullable', 'boolean'],
            'q' => ['nullable', 'string', 'max:160'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->admin->listCases($filters);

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

    public function feature(Request $request, ClinicalCase $case): JsonResponse
    {
        $data = $request->validate(['is_featured' => ['required', 'boolean']]);
        $updated = $this->admin->setFeatured($request->user(), $case, (bool) $data['is_featured']);

        return ApiResponse::success(new ClinicalCaseResource($updated->load(['author.profile', 'specialty', 'category', 'tags', 'activeImages'])), $data['is_featured'] ? 'Case featured.' : 'Case unfeatured.');
    }

    public function media(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', 'string', 'in:active,removed'],
            'case_id' => ['nullable', 'integer'],
            'media_type' => ['nullable', 'string', 'max:40'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->admin->listMedia($filters);

        return ApiResponse::success(
            ClinicalCaseImageResource::collection($paginator->items()),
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

    public function destroyMedia(CaseModerationRequest $request, ClinicalCaseImage $image): JsonResponse
    {
        $updated = $this->admin->removeMedia($request->user(), $image, $request->validated('reason'));

        return ApiResponse::success(new ClinicalCaseImageResource($updated), 'Media removed.');
    }

    public function reviewers(): JsonResponse
    {
        $permissionIds = Permission::whereIn('slug', ['cases.review', 'cases.manage_all'])->pluck('id');

        $users = User::query()
            ->with(['profile:id,user_id,full_name,specialisation,verification_status', 'roles:id,slug,name'])
            ->where('status', 'active')
            ->whereHas('roles.permissions', fn ($q) => $q->whereIn('permissions.id', $permissionIds))
            ->orderBy('name')
            ->limit(100)
            ->get()
            ->map(fn ($user) => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'accountType' => $user->account_type,
                'specialisation' => $user->profile?->specialisation,
                'roles' => $user->roles->map(fn ($r) => $r->slug)->values()->all(),
            ])->values()->all();

        return ApiResponse::success($users);
    }
}
