<?php

namespace App\Http\Controllers\Api\V1\Clinical;

use App\Http\Controllers\Controller;
use App\Http\Requests\Clinical\StepRequest;
use App\Http\Requests\Clinical\StoreCaseRequest;
use App\Http\Requests\Clinical\UpdateCaseImageRequest;
use App\Http\Requests\Clinical\UpdateCaseRequest;
use App\Http\Requests\Clinical\UploadCaseImageRequest;
use App\Http\Resources\ClinicalCaseDetailResource;
use App\Http\Resources\ClinicalCaseImageResource;
use App\Http\Resources\ClinicalCaseResource;
use App\Models\ClinicalCase;
use App\Models\ClinicalCaseImage;
use App\Models\ClinicalCaseStep;
use App\Services\ClinicalCaseService;
use App\Services\ClinicalCaseWorkflowService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class CaseAuthoringController extends Controller
{
    public function __construct(
        private readonly ClinicalCaseService $cases,
        private readonly ClinicalCaseWorkflowService $workflow,
    ) {}

    public function mine(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', 'string', 'in:'.implode(',', ClinicalCase::STATUSES)],
            'specialty' => ['nullable', 'string', 'max:80'],
            'q' => ['nullable', 'string', 'max:160'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->cases->listMine($request->user(), $filters);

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

    public function stats(Request $request): JsonResponse
    {
        return ApiResponse::success($this->cases->authorStats($request->user()));
    }

    public function store(StoreCaseRequest $request): JsonResponse
    {
        $created = $this->cases->createDraft($request->user(), $request->validated());

        return ApiResponse::success(new ClinicalCaseDetailResource($created), 'Draft created.', 201);
    }

    public function show(Request $request, ClinicalCase $case): JsonResponse
    {
        $user = $request->user();
        if ((int) $case->author_id !== (int) $user->id && ! Gate::forUser($user)->allows('view', $case)) {
            abort(404);
        }

        $found = $this->cases->findForUser($user, $case->id);

        return ApiResponse::success(new ClinicalCaseDetailResource($found));
    }

    public function update(UpdateCaseRequest $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->cases->updateCase($request->user(), $case, $request->validated());

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Case saved.');
    }

    public function destroy(Request $request, ClinicalCase $case): JsonResponse
    {
        $this->cases->deleteCase($request->user(), $case);

        return ApiResponse::success(null, 'Case deleted.');
    }

    public function submit(Request $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->submit($request->user(), $case);

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Case submitted for review.');
    }

    public function archive(Request $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->archive($request->user(), $case);

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Case archived.');
    }

    public function restore(Request $request, ClinicalCase $case): JsonResponse
    {
        $updated = $this->workflow->restoreDraft($request->user(), $case);

        return ApiResponse::success(new ClinicalCaseDetailResource($updated), 'Case restored to draft.');
    }

    // ----- Images -----

    public function uploadImage(UploadCaseImageRequest $request, ClinicalCase $case): JsonResponse
    {
        $image = $this->cases->addImage($request->user(), $case, $request->file('image'), $request->validated());

        return ApiResponse::success((new ClinicalCaseImageResource($image))->forCase($case->id), 'Image uploaded.', 201);
    }

    public function updateImage(UpdateCaseImageRequest $request, ClinicalCase $case, ClinicalCaseImage $image): JsonResponse
    {
        $updated = $this->cases->updateImage($request->user(), $case, $image, $request->validated());

        return ApiResponse::success((new ClinicalCaseImageResource($updated))->forCase($case->id), 'Image updated.');
    }

    public function deleteImage(Request $request, ClinicalCase $case, ClinicalCaseImage $image): JsonResponse
    {
        $this->cases->deleteImage($request->user(), $case, $image);

        return ApiResponse::success(null, 'Image removed.');
    }

    public function reorderImages(Request $request, ClinicalCase $case): JsonResponse
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:60'],
            'ids.*' => ['integer'],
        ]);

        $this->cases->reorderImages($request->user(), $case, $data['ids']);

        return ApiResponse::success(null, 'Image order saved.');
    }

    // ----- Procedure steps -----

    public function storeStep(StepRequest $request, ClinicalCase $case): JsonResponse
    {
        $step = $this->cases->createStep($request->user(), $case, $request->validated());

        return ApiResponse::success(['id' => $step->id, 'title' => $step->title, 'description' => $step->description, 'position' => $step->position, 'imageIds' => []], 'Step added.', 201);
    }

    public function updateStep(StepRequest $request, ClinicalCase $case, ClinicalCaseStep $step): JsonResponse
    {
        $updated = $this->cases->updateStep($request->user(), $case, $step, $request->validated());

        return ApiResponse::success(['id' => $updated->id, 'title' => $updated->title, 'description' => $updated->description, 'position' => $updated->position], 'Step updated.');
    }

    public function destroyStep(Request $request, ClinicalCase $case, ClinicalCaseStep $step): JsonResponse
    {
        $this->cases->deleteStep($request->user(), $case, $step);

        return ApiResponse::success(null, 'Step removed.');
    }

    public function reorderSteps(Request $request, ClinicalCase $case): JsonResponse
    {
        $data = $request->validate([
            'step_ids' => ['required', 'array', 'min:1', 'max:60'],
            'step_ids.*' => ['integer'],
        ]);

        $this->cases->reorderSteps($request->user(), $case, $data['step_ids']);

        return ApiResponse::success(null, 'Step order saved.');
    }
}
