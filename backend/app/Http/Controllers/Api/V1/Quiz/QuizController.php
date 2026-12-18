<?php

namespace App\Http\Controllers\Api\V1\Quiz;

use App\Http\Controllers\Controller;
use App\Http\Requests\Quiz\SubmitAttemptRequest;
use App\Http\Resources\AttemptResource;
use App\Http\Resources\QuizDetailResource;
use App\Http\Resources\QuizResource;
use App\Models\QuizAttempt;
use App\Models\QuizCategory;
use App\Services\QuizService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QuizController extends Controller
{
    public function __construct(private readonly QuizService $quizzes) {}

    public function categories(): JsonResponse
    {
        $categories = QuizCategory::orderBy('position')->orderBy('id')->get()->map(fn (QuizCategory $category) => [
            'id' => $category->id,
            'slug' => $category->slug,
            'name' => $category->nameFor(),
        ]);

        return ApiResponse::success($categories);
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'category' => ['nullable', 'string', 'max:60'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->quizzes->listPublished($filters, $request->user());

        return ApiResponse::success(
            QuizResource::collection($paginator->items()),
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

    public function show(Request $request, string $slug): JsonResponse
    {
        $quiz = $this->quizzes->findQuizForUser($slug, $request->user());

        return ApiResponse::success(new QuizDetailResource($quiz));
    }

    public function startAttempt(Request $request, string $slug): JsonResponse
    {
        $attempt = $this->quizzes->startAttempt($request->user(), $slug);
        $attempt->load(['quiz.questions.options', 'answers']);

        return ApiResponse::success(new AttemptResource($attempt), 'Attempt started.', 201);
    }

    public function attempt(Request $request, QuizAttempt $attempt): JsonResponse
    {
        $attempt = $this->quizzes->attemptForUser($request->user(), $attempt);

        return ApiResponse::success(new AttemptResource($attempt));
    }

    public function submit(SubmitAttemptRequest $request, QuizAttempt $attempt): JsonResponse
    {
        $graded = $this->quizzes->submitAttempt($request->user(), $attempt, $request->validated('answers'));

        return ApiResponse::success(new AttemptResource($graded), 'Attempt submitted.');
    }

    public function myAttempts(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->quizzes->history($request->user(), $filters);

        return ApiResponse::success(
            AttemptResource::collection($paginator->items()),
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

    public function myStats(Request $request): JsonResponse
    {
        return ApiResponse::success($this->quizzes->studentStats($request->user()));
    }
}
