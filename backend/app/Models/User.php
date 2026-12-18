<?php

namespace App\Models;

use App\Notifications\DentoraResetPassword;
use App\Notifications\DentoraVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    public const ACCOUNT_TYPES = ['student', 'dentist', 'specialist', 'instructor'];

    protected $fillable = ['name', 'email', 'password', 'account_type', 'status', 'email_verified_at', 'last_login_at'];

    protected $attributes = [
        'account_type' => 'student',
        'status' => 'active',
    ];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function profile(): HasOne
    {
        return $this->hasOne(UserProfile::class);
    }

    public function languagePreference(): HasOne
    {
        return $this->hasOne(UserLanguagePreference::class);
    }

    public function verificationState(): HasOne
    {
        return $this->hasOne(AccountVerificationState::class);
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'role_user')->withPivot(['assigned_by', 'assigned_at'])->withTimestamps();
    }

    public function hasRole(string $slug): bool
    {
        return $this->roles->contains('slug', $slug);
    }

    public function hasAnyRole(array $slugs): bool
    {
        return $this->roles->whereIn('slug', $slugs)->isNotEmpty();
    }

    public function permissionSlugs(): array
    {
        if ($this->hasRole('super_admin')) {
            return Permission::query()->pluck('slug')->all();
        }

        $this->loadMissing('roles.permissions');

        return $this->roles->flatMap(fn (Role $role) => $role->permissions->pluck('slug'))->unique()->values()->all();
    }

    public function hasPermission(string $slug): bool
    {
        return in_array($slug, $this->permissionSlugs(), true);
    }

    public function isAdministrative(): bool
    {
        return $this->hasAnyRole(['super_admin', 'admin', 'moderator']);
    }

    public function coursesTaught(): HasMany
    {
        return $this->hasMany(Course::class, 'instructor_id');
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(CourseEnrollment::class);
    }

    public function lessonProgress(): HasMany
    {
        return $this->hasMany(LessonProgress::class);
    }

    public function quizAttempts(): HasMany
    {
        return $this->hasMany(QuizAttempt::class);
    }

    public function quizzesCreated(): HasMany
    {
        return $this->hasMany(Quiz::class, 'creator_id');
    }

    public function posts(): HasMany
    {
        return $this->hasMany(Post::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    public function postLikes(): HasMany
    {
        return $this->hasMany(PostLike::class);
    }

    public function clinicalCases(): HasMany
    {
        return $this->hasMany(ClinicalCase::class, 'author_id');
    }

    public function clinicalCaseBookmarks(): HasMany
    {
        return $this->hasMany(ClinicalCaseBookmark::class);
    }

    public function clinicalCaseComments(): HasMany
    {
        return $this->hasMany(ClinicalCaseComment::class);
    }

    public function clinicalCaseReviews(): HasMany
    {
        return $this->hasMany(ClinicalCaseReview::class, 'reviewer_id');
    }

    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new DentoraVerifyEmail);
    }

    public function sendPasswordResetNotification($token): void
    {
        $this->notify(new DentoraResetPassword($token));
    }
}
