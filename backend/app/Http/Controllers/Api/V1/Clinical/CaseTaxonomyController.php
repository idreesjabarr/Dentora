<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Http\Requests\Clinical\CategoryRequest;
use App\Http\Requests\Clinical\SettingsRequest;
use App\Http\Requests\Clinical\SpecialtyRequest;
use App\Http\Requests\Clinical\TagRequest;
use App\Models\ClinicalCategory;
use App\Models\ClinicalSpecialty;
use App\Models\ClinicalTag;
use App\Services\ClinicalCaseAdminService;
use App\Services\ClinicalCaseService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CaseTaxonomyController extends Controller
{
    public function __construct(
        private readonly ClinicalCaseAdminService $admin,
        private readonly ClinicalCaseService $cases,
    ) {}

    public function specialties(): JsonResponse
    {
        return ApiResponse::success($this->cases->listSpecialties(false));
    }

    public function storeSpecialty(SpecialtyRequest $request): JsonResponse
    {
        $created = $this->admin->createSpecialty($request->validated());

        return ApiResponse::success($this->specialtyPayload($created), 'Specialty created.', 201);
    }

    public function updateSpecialty(SpecialtyRequest $request, ClinicalSpecialty $specialty): JsonResponse
    {
        $updated = $this->admin->updateSpecialty($specialty, $request->validated());

        return ApiResponse::success($this->specialtyPayload($updated), 'Specialty updated.');
    }

    public function destroySpecialty(ClinicalSpecialty $specialty): JsonResponse
    {
        $this->admin->deleteSpecialty($specialty);

        return ApiResponse::success(null, 'Specialty deleted.');
    }

    public function reorderSpecialties(Request $request): JsonResponse
    {
        $data = $request->validate(['ids' => ['required', 'array', 'min:1', 'max:100'], 'ids.*' => ['integer']]);
        $this->admin->reorderSpecialties($data['ids']);

        return ApiResponse::success(null, 'Specialty order saved.');
    }

    public function categories(): JsonResponse
    {
        return ApiResponse::success($this->cases->listCategories(false));
    }

    public function storeCategory(CategoryRequest $request): JsonResponse
    {
        $created = $this->admin->createCategory($request->validated());

        return ApiResponse::success($this->categoryPayload($created), 'Category created.', 201);
    }

    public function updateCategory(CategoryRequest $request, ClinicalCategory $category): JsonResponse
    {
        $updated = $this->admin->updateCategory($category, $request->validated());

        return ApiResponse::success($this->categoryPayload($updated), 'Category updated.');
    }

    public function destroyCategory(ClinicalCategory $category): JsonResponse
    {
        $this->admin->deleteCategory($category);

        return ApiResponse::success(null, 'Category deleted.');
    }

    public function reorderCategories(Request $request): JsonResponse
    {
        $data = $request->validate(['ids' => ['required', 'array', 'min:1', 'max:100'], 'ids.*' => ['integer']]);
        $this->admin->reorderCategories($data['ids']);

        return ApiResponse::success(null, 'Category order saved.');
    }

    public function tags(): JsonResponse
    {
        $tags = ClinicalTag::query()->withCount('cases')->orderBy('name_en')->get()->map(fn (ClinicalTag $t) => [
            'id' => $t->id,
            'slug' => $t->slug,
            'name' => $t->nameFor(),
            'labels' => $t->labels(),
            'casesCount' => (int) $t->cases_count,
        ])->values();

        return ApiResponse::success($tags);
    }

    public function storeTag(TagRequest $request): JsonResponse
    {
        $created = $this->admin->createTag($request->validated());

        return ApiResponse::success(['id' => $created->id, 'slug' => $created->slug, 'name' => $created->nameFor(), 'labels' => $created->labels()], 'Tag created.', 201);
    }

    public function updateTag(TagRequest $request, ClinicalTag $tag): JsonResponse
    {
        $updated = $this->admin->updateTag($tag, $request->validated());

        return ApiResponse::success(['id' => $updated->id, 'slug' => $updated->slug, 'name' => $updated->nameFor(), 'labels' => $updated->labels()], 'Tag updated.');
    }

    public function destroyTag(ClinicalTag $tag): JsonResponse
    {
        $this->admin->deleteTag($tag);

        return ApiResponse::success(null, 'Tag deleted.');
    }

    public function settings(): JsonResponse
    {
        return ApiResponse::success($this->admin->settings());
    }

    public function updateSettings(SettingsRequest $request): JsonResponse
    {
        return ApiResponse::success($this->admin->updateSettings($request->user(), $request->validated()), 'Settings saved.');
    }

    private function specialtyPayload(ClinicalSpecialty $specialty): array
    {
        return [
            'id' => $specialty->id,
            'slug' => $specialty->slug,
            'name' => $specialty->nameFor(),
            'labels' => $specialty->labels(),
            'descriptions' => $specialty->descriptions(),
            'position' => $specialty->position,
            'isActive' => $specialty->is_active,
            'requiredSections' => $specialty->required_sections,
        ];
    }

    private function categoryPayload(ClinicalCategory $category): array
    {
        return [
            'id' => $category->id,
            'slug' => $category->slug,
            'name' => $category->nameFor(),
            'labels' => $category->labels(),
            'position' => $category->position,
            'isActive' => $category->is_active,
        ];
    }
}
