<?php

use App\Http\Controllers\Api\V1\Academy\AcademyController;
use App\Http\Controllers\Api\V1\Academy\AcademyManageController;
use App\Http\Controllers\Api\V1\Admin\AiAdminController;
use App\Http\Controllers\Api\V1\Admin\AiDocumentController;
use App\Http\Controllers\Api\V1\Admin\AuditLogsController;
use App\Http\Controllers\Api\V1\Admin\OverviewController;
use App\Http\Controllers\Api\V1\Admin\RolesController;
use App\Http\Controllers\Api\V1\Admin\UsersController;
use App\Http\Controllers\Api\V1\Ai\ChatController as AiChatController;
use App\Http\Controllers\Api\V1\Ai\ConversationController as AiConversationController;
use App\Http\Controllers\Api\V1\Ai\StatusController as AiStatusController;
use App\Http\Controllers\Api\V1\Ai\StudyController as AiStudyController;
use App\Http\Controllers\Api\V1\Auth\AuthController;
use App\Http\Controllers\Api\V1\Clinical\CaseAdminController;
use App\Http\Controllers\Api\V1\Clinical\CaseAuthoringController;
use App\Http\Controllers\Api\V1\Clinical\CaseBookmarkController;
use App\Http\Controllers\Api\V1\Clinical\CaseCommentController;
use App\Http\Controllers\Api\V1\Clinical\CaseImageController;
use App\Http\Controllers\Api\V1\Clinical\CaseLibraryController;
use App\Http\Controllers\Api\V1\Clinical\CaseModerationController;
use App\Http\Controllers\Api\V1\Clinical\CaseReportController;
use App\Http\Controllers\Api\V1\Clinical\CaseReviewController;
use App\Http\Controllers\Api\V1\Clinical\CaseTaxonomyController;
use App\Http\Controllers\Api\V1\Community\CommentController;
use App\Http\Controllers\Api\V1\Community\ModerationController;
use App\Http\Controllers\Api\V1\Community\PostController;
use App\Http\Controllers\Api\V1\Community\ReportController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\PublicProfileController;
use App\Http\Controllers\Api\V1\Quiz\QuizController;
use App\Http\Controllers\Api\V1\Quiz\QuizManageController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', HealthController::class);

    // Public browsing endpoints (optional session resolution for enrolled users).
    Route::middleware(['throttle:api', 'optional.auth'])->group(function () {
        Route::get('/academy/categories', [AcademyController::class, 'categories']);
        Route::get('/academy/courses', [AcademyController::class, 'courses']);
        Route::get('/academy/courses/{slug}', [AcademyController::class, 'course']);
        Route::get('/profiles/{username}', [PublicProfileController::class, 'show']);
    });

    // ----- Phase 03: Clinical Case Library (public, optional session) -----
    Route::middleware(['throttle:api', 'optional.auth'])->prefix('cases')->group(function () {
        Route::get('/', [CaseLibraryController::class, 'index']);
        Route::get('/featured', [CaseLibraryController::class, 'featured']);
        Route::get('/popular', [CaseLibraryController::class, 'popular']);
        Route::get('/recent', [CaseLibraryController::class, 'recent']);
        Route::get('/specialties', [CaseLibraryController::class, 'specialties']);
        Route::get('/categories', [CaseLibraryController::class, 'categories']);
        Route::get('/tags', [CaseLibraryController::class, 'tags']);
        Route::post('/{case}/view', [CaseLibraryController::class, 'recordView'])->whereNumber('case')->middleware('throttle:case-view');
        Route::get('/{case}/images/{image}/file', [CaseImageController::class, 'file'])->whereNumber(['case', 'image']);
        Route::get('/{case}/images/{image}/thumbnail', [CaseImageController::class, 'thumbnail'])->whereNumber(['case', 'image']);
        Route::get('/{case}', [CaseLibraryController::class, 'show'])->whereNumber('case');
    });

    Route::middleware('throttle:api')->group(function () {
        Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:register');
        Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
        Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:password-reset');
        Route::post('/auth/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:password-reset');

        Route::get('/auth/email/verify/{id}/{hash}', [AuthController::class, 'verifyEmail'])
            ->middleware(['signed', 'throttle:6,1'])
            ->name('api.auth.verify-email');

        Route::middleware(['auth:sanctum', 'active'])->group(function () {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/auth/logout', [AuthController::class, 'logout']);
            Route::post('/auth/email/resend', [AuthController::class, 'resendVerification'])->middleware('throttle:3,1');

            Route::get('/dashboard', [DashboardController::class, 'show']);

            // ----- Phase 04: AI Dental Learning Assistant -----
            Route::prefix('ai')->middleware('permission:ai.use')->group(function () {
                Route::get('/status', AiStatusController::class);

                Route::get('/conversations', [AiConversationController::class, 'index']);
                Route::post('/conversations', [AiConversationController::class, 'store']);
                Route::delete('/conversations', [AiConversationController::class, 'destroyAll']);
                Route::get('/conversations/{conversation}', [AiConversationController::class, 'show'])->whereNumber('conversation');
                Route::patch('/conversations/{conversation}', [AiConversationController::class, 'update'])->whereNumber('conversation');
                Route::delete('/conversations/{conversation}', [AiConversationController::class, 'destroy'])->whereNumber('conversation');

                Route::middleware('throttle:ai-chat')->group(function () {
                    Route::post('/conversations/{conversation}/messages', [AiChatController::class, 'send'])->whereNumber('conversation');
                    Route::post('/conversations/{conversation}/regenerate', [AiChatController::class, 'regenerate'])->whereNumber('conversation');
                    Route::post('/conversations/{conversation}/stream', [AiChatController::class, 'stream'])->whereNumber('conversation');
                });

                Route::get('/study', [AiStudyController::class, 'index']);
                Route::post('/study/generate/{type}', [AiStudyController::class, 'generate'])->middleware('throttle:ai-study');
                Route::get('/study/items/{item}', [AiStudyController::class, 'show'])->whereNumber('item');
                Route::patch('/study/items/{item}', [AiStudyController::class, 'update'])->whereNumber('item');
                Route::delete('/study/items/{item}', [AiStudyController::class, 'destroy'])->whereNumber('item');
            });

            Route::prefix('admin/ai')->middleware('permission:ai.manage')->group(function () {
                Route::get('/settings', [AiAdminController::class, 'settings']);
                Route::patch('/settings', [AiAdminController::class, 'updateSettings']);
                Route::post('/test', [AiAdminController::class, 'test'])->middleware('throttle:6,1');
                Route::get('/usage', [AiAdminController::class, 'usage']);
                Route::get('/documents', [AiDocumentController::class, 'index']);
                Route::post('/documents', [AiDocumentController::class, 'store'])->middleware('throttle:ai-documents');
                Route::get('/documents/{document}', [AiDocumentController::class, 'show'])->whereNumber('document');
                Route::patch('/documents/{document}', [AiDocumentController::class, 'update'])->whereNumber('document');
                Route::delete('/documents/{document}', [AiDocumentController::class, 'destroy'])->whereNumber('document');
            });

            Route::patch('/profile', [ProfileController::class, 'update']);
            Route::post('/profile/avatar', [ProfileController::class, 'avatar'])->middleware('throttle:uploads');
            Route::post('/profile/request-verification', [ProfileController::class, 'requestVerification']);
            Route::patch('/preferences/language', [ProfileController::class, 'updateLanguage']);

            // Notifications
            Route::get('/notifications', [NotificationController::class, 'index']);
            Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
            Route::post('/notifications/read-all', [NotificationController::class, 'readAll']);
            Route::post('/notifications/{notification}/read', [NotificationController::class, 'read']);

            // Academy — student / learner endpoints
            Route::get('/academy/my/courses', [AcademyController::class, 'myCourses']);
            Route::post('/academy/courses/{slug}/enroll', [AcademyController::class, 'enroll']);
            Route::get('/academy/lessons/{lesson}', [AcademyController::class, 'lesson']);
            Route::post('/academy/lessons/{lesson}/complete', [AcademyController::class, 'completeLesson']);
            Route::delete('/academy/lessons/{lesson}/complete', [AcademyController::class, 'uncompleteLesson']);
            Route::get('/academy/lessons/{lesson}/resource', [AcademyController::class, 'downloadResource']);

            // Academy — instructor / admin management
            Route::prefix('academy/manage')->group(function () {
                Route::get('/stats', [AcademyManageController::class, 'stats']);
                Route::get('/courses', [AcademyManageController::class, 'index']);
                Route::post('/courses', [AcademyManageController::class, 'store']);
                Route::get('/courses/{course}', [AcademyManageController::class, 'show']);
                Route::patch('/courses/{course}', [AcademyManageController::class, 'update']);
                Route::delete('/courses/{course}', [AcademyManageController::class, 'destroy']);
                Route::post('/courses/{course}/publish', [AcademyManageController::class, 'publish']);
                Route::post('/courses/{course}/unpublish', [AcademyManageController::class, 'unpublish']);
                Route::post('/courses/{course}/thumbnail', [AcademyManageController::class, 'uploadThumbnail'])->middleware('throttle:uploads');
                Route::post('/courses/{course}/announcements', [AcademyManageController::class, 'announce']);
                Route::post('/courses/{course}/sections', [AcademyManageController::class, 'storeSection']);
                Route::patch('/sections/{section}', [AcademyManageController::class, 'updateSection']);
                Route::delete('/sections/{section}', [AcademyManageController::class, 'destroySection']);
                Route::post('/sections/{section}/lessons', [AcademyManageController::class, 'storeLesson'])->middleware('throttle:uploads');
                Route::patch('/lessons/{lesson}', [AcademyManageController::class, 'updateLesson']);
                Route::delete('/lessons/{lesson}', [AcademyManageController::class, 'destroyLesson']);
                Route::post('/lessons/{lesson}/image', [AcademyManageController::class, 'uploadLessonImage'])->middleware('throttle:uploads');
                Route::post('/lessons/{lesson}/resource', [AcademyManageController::class, 'uploadLessonResource'])->middleware('throttle:uploads');
            });

            // Quizzes — student endpoints (static segments before {slug})
            Route::get('/quizzes/categories', [QuizController::class, 'categories']);
            Route::get('/quizzes/my/attempts', [QuizController::class, 'myAttempts']);
            Route::get('/quizzes/my/stats', [QuizController::class, 'myStats']);

            // Quizzes — management
            Route::prefix('quizzes/manage')->group(function () {
                Route::get('/quizzes', [QuizManageController::class, 'index']);
                Route::post('/quizzes', [QuizManageController::class, 'store']);
                Route::get('/quizzes/{quiz}', [QuizManageController::class, 'show']);
                Route::patch('/quizzes/{quiz}', [QuizManageController::class, 'update']);
                Route::delete('/quizzes/{quiz}', [QuizManageController::class, 'destroy']);
                Route::post('/quizzes/{quiz}/publish', [QuizManageController::class, 'publish']);
                Route::post('/quizzes/{quiz}/unpublish', [QuizManageController::class, 'unpublish']);
                Route::post('/quizzes/{quiz}/questions', [QuizManageController::class, 'storeQuestion']);
                Route::patch('/questions/{question}', [QuizManageController::class, 'updateQuestion']);
                Route::delete('/questions/{question}', [QuizManageController::class, 'destroyQuestion']);
                Route::get('/quizzes/{quiz}/stats', [QuizManageController::class, 'stats']);
            });

            Route::get('/quizzes', [QuizController::class, 'index']);
            Route::get('/quizzes/attempts/{attempt}', [QuizController::class, 'attempt']);
            Route::post('/quizzes/attempts/{attempt}/submit', [QuizController::class, 'submit'])->middleware('throttle:quiz-attempt');
            Route::post('/quizzes/{slug}/attempts', [QuizController::class, 'startAttempt'])->middleware('throttle:quiz-attempt');
            Route::get('/quizzes/{slug}', [QuizController::class, 'show']);

            // Community
            Route::prefix('community')->group(function () {
                Route::get('/categories', [ReportController::class, 'categories']);
                Route::get('/posts', [PostController::class, 'index']);
                Route::post('/posts', [PostController::class, 'store'])->middleware('throttle:community-post');
                Route::get('/posts/{post}', [PostController::class, 'show']);
                Route::patch('/posts/{post}', [PostController::class, 'update']);
                Route::delete('/posts/{post}', [PostController::class, 'destroy']);
                Route::post('/posts/{post}/image', [PostController::class, 'uploadImage'])->middleware('throttle:uploads');
                Route::delete('/posts/{post}/image', [PostController::class, 'removeImage']);
                Route::post('/posts/{post}/like', [PostController::class, 'like']);
                Route::delete('/posts/{post}/like', [PostController::class, 'unlike']);
                Route::get('/posts/{post}/comments', [PostController::class, 'comments']);
                Route::post('/posts/{post}/comments', [PostController::class, 'storeComment'])->middleware('throttle:community-comment');
                Route::patch('/comments/{comment}', [CommentController::class, 'update']);
                Route::delete('/comments/{comment}', [CommentController::class, 'destroy']);
                Route::post('/reports', [ReportController::class, 'store'])->middleware('throttle:community-report');
            });

            // Administration
            Route::prefix('admin')->group(function () {
                Route::get('/overview', [OverviewController::class, 'index'])->middleware('permission:admin.dashboard.view');
                Route::get('/users', [UsersController::class, 'index'])->middleware('permission:users.view');
                Route::patch('/users/{user}/role', [UsersController::class, 'updateRole'])->middleware('permission:users.manage_roles');
                Route::patch('/users/{user}/verification', [UsersController::class, 'updateVerification'])->middleware('permission:users.verify_professional');
                Route::patch('/users/{user}/status', [UsersController::class, 'updateStatus'])->middleware('permission:users.manage_status');
                Route::get('/verifications', [UsersController::class, 'verifications'])->middleware('permission:users.verify_professional');
                Route::get('/roles', [RolesController::class, 'index'])->middleware('permission:roles.view');
                Route::get('/audit-logs', [AuditLogsController::class, 'index'])->middleware('permission:audit_logs.view');

                Route::prefix('moderation')->middleware('permission:community.moderate')->group(function () {
                    Route::get('/reports', [ModerationController::class, 'reports']);
                    Route::patch('/reports/{report}', [ModerationController::class, 'updateReport']);
                    Route::post('/posts/{post}/hide', [ModerationController::class, 'hidePost']);
                    Route::post('/posts/{post}/restore', [ModerationController::class, 'restorePost']);
                    Route::post('/comments/{comment}/hide', [ModerationController::class, 'hideComment']);
                    Route::post('/comments/{comment}/restore', [ModerationController::class, 'restoreComment']);
                    Route::get('/actions', [ModerationController::class, 'actions']);
                });
            });

            // ----- Phase 03: Clinical Case Library (authenticated) -----
            Route::prefix('cases')->group(function () {
                Route::get('/me/submissions', [CaseAuthoringController::class, 'mine']);
                Route::get('/me/stats', [CaseAuthoringController::class, 'stats']);
                Route::get('/me/bookmarks', [CaseBookmarkController::class, 'index']);
                Route::get('/me/recently-viewed', [CaseBookmarkController::class, 'recentlyViewed']);
                Route::post('/', [CaseAuthoringController::class, 'store'])->middleware('throttle:case-submit');
                Route::post('/reports', [CaseReportController::class, 'store'])->middleware('throttle:case-report');

                Route::prefix('manage')->whereNumber('case')->group(function () {
                    Route::post('/', [CaseAuthoringController::class, 'store'])->middleware('throttle:case-submit');
                    Route::get('/{case}', [CaseAuthoringController::class, 'show']);
                    Route::patch('/{case}', [CaseAuthoringController::class, 'update']);
                    Route::delete('/{case}', [CaseAuthoringController::class, 'destroy']);
                    Route::post('/{case}/submit', [CaseAuthoringController::class, 'submit']);
                    Route::post('/{case}/archive', [CaseAuthoringController::class, 'archive']);
                    Route::post('/{case}/restore', [CaseAuthoringController::class, 'restore']);
                    Route::post('/{case}/images', [CaseAuthoringController::class, 'uploadImage'])->middleware('throttle:case-upload');
                    Route::post('/{case}/images/reorder', [CaseAuthoringController::class, 'reorderImages']);
                    Route::patch('/{case}/images/{image}', [CaseAuthoringController::class, 'updateImage'])->whereNumber('image');
                    Route::delete('/{case}/images/{image}', [CaseAuthoringController::class, 'deleteImage'])->whereNumber('image');
                    Route::post('/{case}/steps', [CaseAuthoringController::class, 'storeStep']);
                    Route::post('/{case}/steps/reorder', [CaseAuthoringController::class, 'reorderSteps']);
                    Route::patch('/{case}/steps/{step}', [CaseAuthoringController::class, 'updateStep'])->whereNumber('step');
                    Route::delete('/{case}/steps/{step}', [CaseAuthoringController::class, 'destroyStep'])->whereNumber('step');
                });

                Route::get('/{case}/history', [CaseReviewController::class, 'history'])->whereNumber('case');
                Route::post('/{case}/bookmark', [CaseBookmarkController::class, 'store'])->whereNumber('case');
                Route::delete('/{case}/bookmark', [CaseBookmarkController::class, 'destroy'])->whereNumber('case');
                Route::get('/{case}/comments', [CaseCommentController::class, 'index'])->whereNumber('case');
                Route::post('/{case}/comments', [CaseCommentController::class, 'store'])->whereNumber('case')->middleware('throttle:case-comment');
                Route::patch('/comments/{comment}', [CaseCommentController::class, 'update'])->whereNumber('comment');
                Route::delete('/comments/{comment}', [CaseCommentController::class, 'destroy'])->whereNumber('comment');

                // Reviewer workflow
                Route::prefix('review')->middleware('permission.any:cases.review,cases.manage_all,cases.publish')->group(function () {
                    Route::get('/', [CaseReviewController::class, 'queue']);
                    Route::get('/stats', [CaseReviewController::class, 'stats']);
                    Route::get('/{case}', [CaseReviewController::class, 'show'])->whereNumber('case');
                    Route::post('/{case}/start', [CaseReviewController::class, 'start'])->whereNumber('case');
                    Route::post('/{case}/request-revision', [CaseReviewController::class, 'requestRevision'])->whereNumber('case');
                    Route::post('/{case}/approve', [CaseReviewController::class, 'approve'])->whereNumber('case');
                    Route::post('/{case}/reject', [CaseReviewController::class, 'reject'])->whereNumber('case');
                    Route::post('/{case}/publish', [CaseReviewController::class, 'publish'])->whereNumber('case');
                    Route::post('/{case}/unpublish', [CaseReviewController::class, 'unpublish'])->whereNumber('case');
                    Route::post('/{case}/note', [CaseReviewController::class, 'note'])->whereNumber('case');
                    Route::post('/{case}/assign', [CaseReviewController::class, 'assign'])->whereNumber('case');
                });

                // Clinical moderation (comments and reports)
                Route::prefix('moderation')->middleware('permission.any:cases.moderate_comments,cases.manage_all')->group(function () {
                    Route::get('/reports', [CaseModerationController::class, 'reports']);
                    Route::patch('/reports/{report}', [CaseModerationController::class, 'updateReport'])->whereNumber('report');
                    Route::post('/comments/{comment}/{action}', [CaseModerationController::class, 'commentAction'])
                        ->whereNumber('comment')
                        ->whereIn('action', ['hide', 'restore', 'remove']);
                    Route::get('/actions', [CaseModerationController::class, 'actions']);
                });

                // Clinical administration (case management, media, taxonomy, analytics, settings)
                Route::prefix('admin')->middleware('permission.any:cases.manage_taxonomy,cases.manage_all')->group(function () {
                    Route::get('/stats', [CaseAdminController::class, 'stats']);
                    Route::get('/cases', [CaseAdminController::class, 'cases']);
                    Route::post('/cases/{case}/feature', [CaseAdminController::class, 'feature'])->whereNumber('case');
                    Route::get('/media', [CaseAdminController::class, 'media']);
                    Route::delete('/media/{image}', [CaseAdminController::class, 'destroyMedia'])->whereNumber('image');
                    Route::get('/reviewers', [CaseAdminController::class, 'reviewers']);
                    Route::get('/specialties', [CaseTaxonomyController::class, 'specialties']);
                    Route::post('/specialties', [CaseTaxonomyController::class, 'storeSpecialty']);
                    Route::post('/specialties/reorder', [CaseTaxonomyController::class, 'reorderSpecialties']);
                    Route::patch('/specialties/{specialty}', [CaseTaxonomyController::class, 'updateSpecialty'])->whereNumber('specialty');
                    Route::delete('/specialties/{specialty}', [CaseTaxonomyController::class, 'destroySpecialty'])->whereNumber('specialty');
                    Route::get('/categories', [CaseTaxonomyController::class, 'categories']);
                    Route::post('/categories', [CaseTaxonomyController::class, 'storeCategory']);
                    Route::post('/categories/reorder', [CaseTaxonomyController::class, 'reorderCategories']);
                    Route::patch('/categories/{category}', [CaseTaxonomyController::class, 'updateCategory'])->whereNumber('category');
                    Route::delete('/categories/{category}', [CaseTaxonomyController::class, 'destroyCategory'])->whereNumber('category');
                    Route::get('/tags', [CaseTaxonomyController::class, 'tags']);
                    Route::post('/tags', [CaseTaxonomyController::class, 'storeTag']);
                    Route::patch('/tags/{tag}', [CaseTaxonomyController::class, 'updateTag'])->whereNumber('tag');
                    Route::delete('/tags/{tag}', [CaseTaxonomyController::class, 'destroyTag'])->whereNumber('tag');
                    Route::get('/settings', [CaseTaxonomyController::class, 'settings']);
                    Route::patch('/settings', [CaseTaxonomyController::class, 'updateSettings']);
                });
            });
        });
    });
});
