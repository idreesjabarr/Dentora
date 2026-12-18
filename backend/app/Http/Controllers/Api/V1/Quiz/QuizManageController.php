<?php

namespace App\Http\Controllers\Api\V1\Quiz;

use App\Http\Controllers\Controller;
use App\Http\Requests\Quiz\StoreQuestionRequest;
use App\Http\Requests\Quiz\StoreQuizRequest;
use App\Http\Requests\Quiz\UpdateQuestionRequest;
use App\Http\Requests\Quiz\UpdateQuizRequest;
use App\Http\Resources\QuizDetailResource;
use App\Http\Resources\QuizResource;
use App\Models\Quiz;
use App\Models\QuizQuestion;
use App\Services\QuizService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class QuizManageController extends Controller
{
    public function __construct(private readonly QuizService $quizzes) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', 'string', 'in:draft,published'],
            'per_page' => ['nullable', 'integer', 'between:1,50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $paginator = $this->quizzes->manageQuizzes($request->user(), $filters);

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

    public function store(StoreQuizRequest $request): JsonResponse
    {
        $quiz = $this->quizzes->createQuiz($request->user(), $request->validated());

        return ApiResponse::success(new QuizDetailResource($quiz->load(['category', 'creator.profile', 'questions.options'])), 'Quiz created as draft.', 201);
    }

    public function show(Request $request, Quiz $quiz): JsonResponse
    {
        Gate::forUser($request->user())->authorize('update', $quiz);
        $quiz->load(['category', 'creator.profile', 'questions.options']);

        return ApiResponse::success(new QuizDetailResource($quiz));
    }

    public function update(UpdateQuizRequest $request, Quiz $quiz): JsonResponse
    {
        $updated = $this->quizzes->updateQuiz($request->user(), $quiz, $request->validated());

        return ApiResponse::success(new QuizDetailResource($updated), 'Quiz updated.');
    }

    public function destroy(Request $request, Quiz $quiz): JsonResponse
    {
        $this->quizzes->deleteQuiz($request->user(), $quiz);

        return ApiResponse::success(null, 'Quiz deleted.');
    }

    public function publish(Request $request, Quiz $quiz): JsonResponse
    {
        $updated = $this->quizzes->publishQuiz($request->user(), $quiz);

        return ApiResponse::success(new QuizDetailResource($updated), 'Quiz published.');
    }

    public function unpublish(Request $request, Quiz $quiz): JsonResponse
    {
        $updated = $this->quizzes->unpublishQuiz($request->user(), $quiz);

        return ApiResponse::success(new QuizDetailResource($updated), 'Quiz moved to draft.');
    }

    public function storeQuestion(StoreQuestionRequest $request, Quiz $quiz): JsonResponse
    {
        $this->quizzes->createQuestion($request->user(), $quiz, $request->validated());
        $quiz->load(['category', 'creator.profile', 'questions.options']);

        return ApiResponse::success(new QuizDetailResource($quiz), 'Question added.', 201);
    }

    public function updateQuestion(UpdateQuestionRequest $request, QuizQuestion $question): JsonResponse
    {
        $updated = $this->quizzes->updateQuestion($request->user(), $question, $request->validated());
        $quiz = $updated->quiz->load(['category', 'creator.profile', 'questions.options']);

        return ApiResponse::success(new QuizDetailResource($quiz), 'Question updated.');
    }

    public function destroyQuestion(Request $request, QuizQuestion $question): JsonResponse
    {
        $quiz = $question->quiz;
        $this->quizzes->deleteQuestion($request->user(), $question);
        $quiz->load(['category', 'creator.profile', 'questions.options']);

        return ApiResponse::success(new QuizDetailResource($quiz), 'Question deleted.');
    }

    public function stats(Request $request, Quiz $quiz): JsonResponse
    {
        Gate::forUser($request->user())->authorize('viewStats', $quiz);

        return ApiResponse::success($this->quizzes->quizStats($quiz));
    }
}
