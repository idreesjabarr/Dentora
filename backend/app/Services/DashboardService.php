<?php

namespace App\Services;

use App\Http\Resources\AttemptResource;
use App\Http\Resources\ClinicalCaseResource;
use App\Http\Resources\CourseResource;
use App\Http\Resources\NotificationResource;
use App\Http\Resources\QuizResource;
use App\Http\Resources\UserResource;
use App\Models\ClinicalCase;
use App\Models\ClinicalCaseBookmark;
use App\Models\ClinicalCaseComment;
use App\Models\ClinicalCaseReview;
use App\Models\Comment;
use App\Models\Course;
use App\Models\CourseEnrollment;
use App\Models\Post;
use App\Models\Quiz;
use App\Models\QuizAttempt;
use App\Models\User;

class DashboardService
{
    public function __construct(
        private readonly AdminService $admin,
        private readonly AcademyService $academy,
        private readonly NotificationService $notifications,
        private readonly ClinicalCaseService $cases,
        private readonly ClinicalCaseWorkflowService $caseWorkflow,
    ) {}

    public function forUser(User $user): array
    {
        $user->load(['roles.permissions', 'profile', 'languagePreference', 'verificationState']);

        $recentNotifications = $this->notifications->listFor($user, ['per_page' => 5]);

        $data = [
            'user' => (new UserResource($user))->resolve(),
            'notifications' => [
                'unread' => $this->notifications->unreadCount($user),
                'recent' => NotificationResource::collection($recentNotifications->items())->resolve(),
            ],
            'panels' => [],
        ];

        $isStudent = $user->account_type === 'student' || $user->hasRole('student');
        if ($isStudent) {
            $data['panels']['student'] = $this->studentPanel($user);
        }

        $isProfessional = in_array($user->account_type, ['dentist', 'specialist'], true) || $user->hasRole('dentist');
        if ($isProfessional) {
            $data['panels']['professional'] = $this->professionalPanel($user);
        }

        $isInstructor = $user->hasRole('instructor') || $user->hasPermission('academy.courses.manage');
        if ($isInstructor) {
            $data['panels']['instructor'] = $this->instructorPanel($user);
        }

        if ($user->hasPermission('admin.dashboard.view')) {
            $data['panels']['admin'] = $this->admin->overview();
        }

        return $data;
    }

    private function studentPanel(User $user): array
    {
        $enrollments = CourseEnrollment::with(['course.category', 'course.instructor.profile', 'course.lessons', 'course.enrollments', 'course.sections'])
            ->where('user_id', $user->id)
            ->whereHas('course')
            ->orderByDesc('enrolled_at')
            ->limit(5)
            ->get();

        $enrolledCourses = $enrollments->map(function (CourseEnrollment $enrollment) use ($user) {
            if (! $enrollment->course) {
                return null;
            }

            return [
                'enrollmentId' => $enrollment->id,
                'status' => $enrollment->status,
                'enrolledAt' => $enrollment->enrolled_at?->toISOString(),
                'progress' => $this->academy->progressFor($enrollment->course, $user),
                'course' => (new CourseResource($enrollment->course->loadCount(['lessons', 'enrollments'])))->resolve(request()),
            ];
        })->filter()->values();

        $attempts = QuizAttempt::with(['quiz.category', 'answers', 'quiz.questions.options'])
            ->where('user_id', $user->id)
            ->where('status', QuizAttempt::STATUS_SUBMITTED)
            ->orderByDesc('submitted_at')
            ->limit(5)
            ->get();

        return [
            'enrolledCourses' => $enrolledCourses,
            'recentQuizResults' => AttemptResource::collection($attempts)->resolve(request()),
            'communityActivity' => $this->communityActivity($user),
            'clinical' => [
                'savedCount' => ClinicalCaseBookmark::where('user_id', $user->id)->count(),
                'recentlyViewed' => ClinicalCaseResource::collection($this->cases->recentlyViewed($user, 4))->resolve(request()),
                'specialties' => $this->cases->listSpecialties()->sortByDesc('casesCount')->take(4)->values()->all(),
                'discussionActivity' => $this->caseDiscussionActivity($user),
            ],
        ];
    }

    private function professionalPanel(User $user): array
    {
        $courses = Course::query()
            ->published()
            ->with(['category', 'instructor.profile'])
            ->withCount(['lessons', 'enrollments'])
            ->orderByDesc('published_at')
            ->limit(4)
            ->get();

        $attempts = QuizAttempt::with(['quiz.category', 'answers', 'quiz.questions.options'])
            ->where('user_id', $user->id)
            ->where('status', QuizAttempt::STATUS_SUBMITTED)
            ->orderByDesc('submitted_at')
            ->limit(5)
            ->get();

        return [
            'availableCourses' => CourseResource::collection($courses)->resolve(request()),
            'quizHistory' => AttemptResource::collection($attempts)->resolve(request()),
            'communityActivity' => $this->communityActivity($user),
            'clinical' => [
                'myCases' => $this->cases->authorStats($user),
                'savedCount' => ClinicalCaseBookmark::where('user_id', $user->id)->count(),
                'submittedCases' => $this->myClinicalCases($user),
                'discussionActivity' => $this->caseDiscussionActivity($user),
                'canAuthor' => $this->cases->canAuthor($user),
            ],
        ];
    }

    private function instructorPanel(User $user): array
    {
        $manageAll = $user->hasPermission('academy.courses.manage_all');

        $courses = Course::query()
            ->with(['category', 'instructor.profile'])
            ->withCount(['lessons', 'enrollments', 'sections'])
            ->when(! $manageAll, fn ($query) => $query->where('instructor_id', $user->id))
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        $quizzes = Quiz::query()
            ->with(['category', 'creator.profile'])
            ->withCount('questions')
            ->when(! $manageAll, fn ($query) => $query->where('creator_id', $user->id))
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        $canReview = $user->hasPermission('cases.review') || $user->hasPermission('cases.manage_all') || $user->hasPermission('cases.publish');

        return [
            'stats' => $this->academy->instructorStats($user),
            'courses' => CourseResource::collection($courses)->resolve(request()),
            'quizzes' => QuizResource::collection($quizzes)->resolve(request()),
            'clinical' => [
                'review' => $canReview ? $this->caseWorkflow->reviewStats($user) : null,
                'recentReviews' => $canReview ? $this->recentCaseReviews($user) : [],
                'myCases' => $this->cases->authorStats($user),
                'publishedCases' => ClinicalCaseResource::collection(
                    ClinicalCase::query()->published()->with(['author.profile', 'specialty', 'category', 'tags', 'activeImages'])
                        ->orderByDesc('published_at')->limit(4)->get()
                )->resolve(request()),
            ],
        ];
    }

    private function myClinicalCases(User $user): array
    {
        return ClinicalCaseResource::collection(
            ClinicalCase::query()
                ->with(['specialty', 'category', 'tags', 'activeImages'])
                ->where('author_id', $user->id)
                ->orderByDesc('updated_at')
                ->limit(4)
                ->get()
        )->resolve(request());
    }

    private function caseDiscussionActivity(User $user): array
    {
        return ClinicalCaseComment::query()
            ->with(['clinicalCase:id,title_ku,title_ar,title_en,status'])
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(4)
            ->get()
            ->map(fn (ClinicalCaseComment $comment) => [
                'id' => $comment->id,
                'body' => mb_substr($comment->body, 0, 160),
                'status' => $comment->status,
                'caseId' => $comment->clinical_case_id,
                'caseTitle' => $comment->clinicalCase?->titleFor(),
                'createdAt' => $comment->created_at?->toISOString(),
            ])->values()->all();
    }

    private function recentCaseReviews(User $user): array
    {
        return ClinicalCaseReview::query()
            ->with(['clinicalCase:id,title_ku,title_ar,title_en,status'])
            ->where('reviewer_id', $user->id)
            ->whereIn('action', ['approved', 'rejected', 'revision_requested', 'published'])
            ->orderByDesc('id')
            ->limit(5)
            ->get()
            ->map(fn (ClinicalCaseReview $review) => [
                'id' => $review->id,
                'action' => $review->action,
                'caseId' => $review->clinical_case_id,
                'caseTitle' => $review->clinicalCase?->titleFor(),
                'comment' => $review->comment,
                'createdAt' => $review->created_at?->toISOString(),
            ])->values()->all();
    }

    private function communityActivity(User $user): array
    {
        $posts = Post::with(['author.profile', 'category'])
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(3)
            ->get();

        $comments = Comment::with(['author.profile', 'post:id,body'])
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(3)
            ->get();

        return [
            'posts' => $posts->map(fn (Post $post) => [
                'id' => $post->id,
                'body' => mb_substr($post->body, 0, 160),
                'likesCount' => (int) $post->likes_count,
                'commentsCount' => (int) $post->comments_count,
                'createdAt' => $post->created_at?->toISOString(),
            ])->values(),
            'comments' => $comments->map(fn (Comment $comment) => [
                'id' => $comment->id,
                'body' => mb_substr($comment->body, 0, 160),
                'postId' => $comment->post_id,
                'createdAt' => $comment->created_at?->toISOString(),
            ])->values(),
        ];
    }
}
