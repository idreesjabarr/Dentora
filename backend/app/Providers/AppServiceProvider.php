<?php

namespace App\Providers;

use App\Models\ClinicalCase;
use App\Models\ClinicalCaseComment;
use App\Models\Comment;
use App\Models\Course;
use App\Models\Post;
use App\Models\Quiz;
use App\Policies\ClinicalCaseCommentPolicy;
use App\Policies\ClinicalCasePolicy;
use App\Policies\CommentPolicy;
use App\Policies\CoursePolicy;
use App\Policies\PostPolicy;
use App\Policies\QuizPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Gate::policy(Course::class, CoursePolicy::class);
        Gate::policy(Quiz::class, QuizPolicy::class);
        Gate::policy(Post::class, PostPolicy::class);
        Gate::policy(Comment::class, CommentPolicy::class);
        Gate::policy(ClinicalCase::class, ClinicalCasePolicy::class);
        Gate::policy(ClinicalCaseComment::class, ClinicalCaseCommentPolicy::class);
        // In production, generated URLs (signed email verification links, etc.)
        // always use APP_URL so they stay stable behind proxies and through the
        // frontend /api/* same-origin proxy.
        if ($this->app->isProduction()) {
            URL::forceRootUrl(rtrim((string) config('app.url'), '/'));
        }

        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute(90)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('login', function (Request $request) {
            $key = mb_strtolower((string) $request->input('email')).'|'.$request->ip();

            return Limit::perMinute(5)->by($key)->response(function (Request $request, array $headers) {
                return response()->json([
                    'success' => false,
                    'message' => 'Too many sign-in attempts. Please wait a minute and try again.',
                    'error' => ['code' => 'TOO_MANY_REQUESTS', 'details' => (object) []],
                    'meta' => (object) [],
                ], 429, $headers);
            });
        });

        RateLimiter::for('register', function (Request $request) {
            return Limit::perMinute(10)->by($request->ip());
        });

        RateLimiter::for('password-reset', function (Request $request) {
            $key = mb_strtolower((string) $request->input('email')).'|'.$request->ip();

            return Limit::perMinute(3)->by($key);
        });

        RateLimiter::for('community-post', function (Request $request) {
            return Limit::perMinute(10)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('community-comment', function (Request $request) {
            return Limit::perMinute(30)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('community-report', function (Request $request) {
            return Limit::perMinute(10)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('quiz-attempt', function (Request $request) {
            return Limit::perMinute(15)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('ai-chat', function (Request $request) {
            return Limit::perMinute(max(1, (int) \App\Services\Ai\AiSettings::get('per_minute')))->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('ai-study', function (Request $request) {
            return Limit::perMinute(max(1, (int) config('ai.limits.study_per_minute')))->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('ai-documents', function (Request $request) {
            return Limit::perMinute(10)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('uploads', function (Request $request) {
            return Limit::perMinute(30)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('case-upload', function (Request $request) {
            return Limit::perMinute(30)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('case-submit', function (Request $request) {
            return Limit::perMinute(20)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('case-comment', function (Request $request) {
            return Limit::perMinute(20)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('case-report', function (Request $request) {
            return Limit::perMinute(10)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('case-view', function (Request $request) {
            return Limit::perMinute(60)->by($request->user()?->id ?: $request->ip());
        });
    }
}
