<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Comment;
use App\Models\ContentReport;
use App\Models\Course;
use App\Models\CourseEnrollment;
use App\Models\CourseLesson;
use App\Models\ModerationAction;
use App\Models\Post;
use App\Models\Quiz;
use App\Models\QuizAttempt;
use App\Models\Role;
use App\Models\User;
use App\Models\UserProfile;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class AdminService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly NotificationService $notifications,
        private readonly ClinicalCaseAdminService $clinical,
    ) {}

    public function overview(): array
    {
        $submittedAttempts = QuizAttempt::where('status', QuizAttempt::STATUS_SUBMITTED);
        $submittedCount = (clone $submittedAttempts)->count();
        $passedCount = (clone $submittedAttempts)->where('passed', true)->count();
        $openReports = ContentReport::where('status', ContentReport::STATUS_OPEN)->count();

        return [
            'users' => [
                'total' => User::count(),
                'active' => User::where('status', 'active')->count(),
                'suspended' => User::where('status', 'suspended')->count(),
                'verified_email' => User::whereNotNull('email_verified_at')->count(),
            ],
            'account_types' => [
                'student' => User::where('account_type', 'student')->count(),
                'dentist' => User::where('account_type', 'dentist')->count(),
                'specialist' => User::where('account_type', 'specialist')->count(),
                'instructor' => User::where('account_type', 'instructor')->count(),
            ],
            'roles' => Role::withCount('users')->orderBy('id')->get()->map(fn (Role $role) => [
                'slug' => $role->slug,
                'name' => $role->name,
                'users' => (int) $role->users_count,
            ])->values(),
            'verification' => [
                'pending' => UserProfile::where('verification_status', 'pending')->count(),
                'verified' => UserProfile::where('verification_status', 'verified')->count(),
                'unverified' => UserProfile::where('verification_status', 'unverified')->count(),
                'rejected' => UserProfile::where('verification_status', 'rejected')->count(),
            ],
            'academy' => [
                'courses_total' => Course::count(),
                'courses_published' => Course::where('status', Course::STATUS_PUBLISHED)->count(),
                'courses_draft' => Course::where('status', Course::STATUS_DRAFT)->count(),
                'lessons' => CourseLesson::count(),
                'enrollments' => CourseEnrollment::count(),
                'completed_enrollments' => CourseEnrollment::where('status', 'completed')->count(),
            ],
            'quizzes' => [
                'total' => Quiz::count(),
                'published' => Quiz::where('status', Quiz::STATUS_PUBLISHED)->count(),
                'submitted_attempts' => $submittedCount,
                'average_percentage' => $submittedCount > 0 ? round((float) (clone $submittedAttempts)->avg('percentage'), 2) : 0,
                'pass_rate' => $submittedCount > 0 ? round($passedCount / $submittedCount * 100, 2) : 0,
            ],
            'moderation' => [
                'open_reports' => $openReports,
                'total_reports' => ContentReport::count(),
                'hidden_posts' => Post::where('status', Post::STATUS_HIDDEN)->count(),
                'hidden_comments' => Comment::where('status', Comment::STATUS_HIDDEN)->count(),
                'posts' => Post::count(),
                'comments' => Comment::count(),
                'actions_today' => ModerationAction::where('created_at', '>=', now()->startOfDay())->count(),
            ],
            'clinical' => $this->clinicalOverview(),
            'recent_audit' => AuditLog::with('user:id,name,email')->latest('id')->limit(5)->get()->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'action' => $log->action,
                'description' => $log->description,
                'actor' => $log->user ? ['id' => $log->user->id, 'name' => $log->user->name] : null,
                'createdAt' => $log->created_at?->toISOString(),
            ])->values(),
        ];
    }

    public function listVerifications(array $filters): LengthAwarePaginator
    {
        $status = $filters['status'] ?? 'pending';

        return User::query()
            ->with(['roles', 'profile', 'languagePreference', 'verificationState'])
            ->whereHas('profile', fn ($query) => $query->where('verification_status', $status))
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 50))
            ->withQueryString();
    }

    public function updateStatus(User $actor, User $target, string $status): User
    {
        if (! in_array($status, ['active', 'suspended'], true)) {
            throw ValidationException::withMessages(['status' => ['Unsupported account status.']]);
        }

        if ((int) $actor->id === (int) $target->id) {
            throw ValidationException::withMessages(['status' => ['You cannot change your own account status.']]);
        }

        if ($target->hasRole('super_admin') && ! $actor->hasRole('super_admin')) {
            throw new AccessDeniedHttpException('Only a Super Admin can modify a Super Admin account.');
        }

        if ($target->hasRole('admin') && ! $actor->hasRole('super_admin')) {
            throw new AccessDeniedHttpException('Only a Super Admin can change the status of an administrator.');
        }

        if ($status === 'suspended' && $target->hasRole('super_admin')) {
            $remaining = User::whereHas('roles', fn ($query) => $query->where('slug', 'super_admin'))
                ->where('id', '!=', $target->id)
                ->where('status', 'active')
                ->count();

            if ($remaining === 0) {
                throw ValidationException::withMessages(['status' => ['The platform must keep at least one active Super Admin.']]);
            }
        }

        $previous = $target->status;
        $target->update(['status' => $status]);

        if ($status === 'suspended') {
            DB::table('sessions')->where('user_id', $target->id)->delete();
        }

        $this->audit->log('admin.user_status_updated', $target, 'User status changed.', [
            'from' => $previous,
            'to' => $status,
        ]);

        return $target->fresh();
    }

    public function listUsers(array $filters): LengthAwarePaginator
    {
        return User::query()
            ->with(['roles', 'profile', 'languagePreference', 'verificationState'])
            ->when($filters['q'] ?? null, function ($query, $q) {
                $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], mb_strtolower($q)).'%';
                $query->where(function ($inner) use ($like) {
                    $inner->whereRaw('LOWER(name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(email) LIKE ?', [$like]);
                });
            })
            ->when($filters['account_type'] ?? null, fn ($query, $type) => $query->where('account_type', $type))
            ->when($filters['role'] ?? null, fn ($query, $role) => $query->whereHas('roles', fn ($q) => $q->where('slug', $role)))
            ->when($filters['verification_status'] ?? null, fn ($query, $status) => $query->whereHas('profile', fn ($q) => $q->where('verification_status', $status)))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 50))
            ->withQueryString();
    }

    public function updateRole(User $actor, User $target, string $roleSlug): User
    {
        $role = Role::where('slug', $roleSlug)->firstOrFail();

        $restricted = ['super_admin', 'admin'];

        if ($target->hasRole('super_admin') && ! $actor->hasRole('super_admin')) {
            throw new AccessDeniedHttpException('Only a Super Admin can modify a Super Admin account.');
        }

        if (in_array($roleSlug, $restricted, true) && ! $actor->hasRole('super_admin')) {
            throw new AccessDeniedHttpException('Only a Super Admin can assign this role.');
        }

        if ($target->hasRole('super_admin') && $roleSlug !== 'super_admin' && $actor->id === $target->id) {
            throw ValidationException::withMessages(['role' => ['You cannot remove your own Super Admin role.']]);
        }

        if ($target->hasRole('super_admin') && $roleSlug !== 'super_admin') {
            $remaining = User::whereHas('roles', fn ($q) => $q->where('slug', 'super_admin'))
                ->where('id', '!=', $target->id)
                ->count();

            if ($remaining === 0) {
                throw ValidationException::withMessages(['role' => ['The platform must keep at least one Super Admin.']]);
            }
        }

        $previous = $target->roles->pluck('slug')->all();

        DB::transaction(function () use ($actor, $target, $role) {
            $target->roles()->detach();
            $target->roles()->attach($role->id, ['assigned_by' => $actor->id, 'assigned_at' => now()]);
        });

        $this->audit->log('admin.user_role_updated', $target, 'User role changed.', [
            'from' => $previous,
            'to' => $role->slug,
        ]);

        return $target->fresh();
    }

    public function updateVerification(User $actor, User $target, string $decision, ?string $note = null): User
    {
        $profile = $target->profile;

        if (! $profile) {
            throw ValidationException::withMessages(['user' => ['This account has no profile to verify.']]);
        }

        if ($profile->verification_status === 'unverified' && ! $target->isAdministrative() && ! in_array($target->account_type, config('rbac.roles_requiring_verification'), true)) {
            throw ValidationException::withMessages(['user' => ['This account type does not require professional verification.']]);
        }

        $status = $decision === 'approved' ? 'verified' : 'rejected';

        $profile->update([
            'verification_status' => $status,
            'verification_note' => $note,
            'reviewed_by' => $actor->id,
            'reviewed_at' => now(),
        ]);

        $target->verificationState()->updateOrCreate(
            ['user_id' => $target->id],
            [
                'professional_status' => $status,
                'professional_verified_at' => $status === 'verified' ? now() : null,
                'reviewed_by' => $actor->id,
                'review_note' => $note,
            ]
        );

        $this->audit->log('admin.verification_'.$status, $target, 'Professional verification '.$status.'.', [
            'decision' => $decision,
            'note' => $note,
        ]);

        $this->notifications->send(
            $target,
            'verification',
            $status === 'verified' ? 'Professional verification approved' : 'Professional verification needs attention',
            $status === 'verified'
                ? 'Your professional verification has been approved.'
                : 'Your professional verification was reviewed and needs attention.'.($note ? ' Note: '.$note : ''),
            '/dashboard/profile',
            ['status' => $status, 'note' => $note]
        );

        return $target->fresh();
    }

    public function rolesWithPermissions()
    {
        return Role::with('permissions')->orderBy('id')->get();
    }

    public function auditLogs(array $filters): LengthAwarePaginator
    {
        return AuditLog::with('user:id,name,email')
            ->when($filters['action'] ?? null, fn ($query, $action) => $query->where('action', 'like', $action.'%'))
            ->when($filters['user_id'] ?? null, fn ($query, $userId) => $query->where('user_id', $userId))
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 20), 100));
    }

    private function clinicalOverview(): array
    {
        $stats = $this->clinical->stats();

        return [
            'totals' => $stats['totals'],
            'byStatus' => $stats['byStatus'],
            'bySpecialty' => $stats['bySpecialty'],
            'moderation' => [
                'openReports' => $stats['moderation']['openReports'],
                'hiddenComments' => $stats['moderation']['hiddenComments'],
                'removedComments' => $stats['moderation']['removedComments'],
                'removedImages' => $stats['moderation']['removedImages'],
                'recentActions' => array_slice($stats['moderation']['recentActions'], 0, 5),
            ],
            'submissionTrends' => $stats['submissionTrends'],
        ];
    }
}
