<?php

namespace App\Services;

use App\Models\Role;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Auth\Events\Registered;
use Illuminate\Auth\Events\Verified;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class AuthService
{
    public function __construct(private readonly AuditService $audit) {}

    public function register(array $data): User
    {
        $user = DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['full_name'],
                'email' => Str::lower($data['email']),
                'password' => Hash::make($data['password']),
                'account_type' => $data['account_type'],
                'status' => 'active',
            ]);

            $roleSlug = config('rbac.account_type_roles')[$data['account_type']];
            $role = Role::where('slug', $roleSlug)->firstOrFail();

            $user->roles()->attach($role->id, ['assigned_at' => now()]);

            $user->profile()->create([
                'full_name' => $data['full_name'],
                'university' => $data['university'] ?? null,
                'academic_year' => $data['academic_year'] ?? null,
                'specialisation' => $data['specialisation'] ?? null,
                'qualifications' => $data['qualifications'] ?? null,
                'country' => $data['country'],
                'city' => $data['city'],
                'verification_status' => 'unverified',
            ]);

            $user->languagePreference()->create([
                'locale' => $data['locale'] ?? 'ku',
            ]);

            $requiresVerification = in_array($data['account_type'], config('rbac.roles_requiring_verification'), true);

            $user->verificationState()->create([
                'email_status' => 'unverified',
                'professional_status' => $requiresVerification ? 'unverified' : 'not_applicable',
            ]);

            return $user;
        });

        event(new Registered($user));

        $this->audit->authEvent('register', $user->id, $user->email, ['account_type' => $user->account_type]);
        $this->audit->log('auth.registered', $user, 'New account registered.', [
            'account_type' => $user->account_type,
        ], $user->id);

        $this->establishSession($user, false);

        return $user;
    }

    public function login(string $email, string $password, bool $remember = false): User
    {
        $email = Str::lower($email);

        if (! Auth::guard('web')->attempt(['email' => $email, 'password' => $password], $remember)) {
            $this->audit->authEvent('login_failed', null, $email);

            throw ValidationException::withMessages([
                'email' => ['These credentials do not match our records.'],
            ]);
        }

        /** @var User $user */
        $user = Auth::guard('web')->user();

        if ($user->status !== 'active') {
            Auth::guard('web')->logout();
            $this->audit->authEvent('login_blocked', $user->id, $email, ['reason' => 'status_'.$user->status]);

            throw new AccessDeniedHttpException('This account is not active. Please contact support.');
        }

        $this->establishSession($user, $remember);

        $this->audit->authEvent('login', $user->id, $user->email);
        $this->audit->log('auth.login', $user, 'User signed in.', [], $user->id);

        return $user;
    }

    public function logout(): void
    {
        $user = Auth::guard('web')->user();

        if ($user) {
            $this->audit->authEvent('logout', $user->id, $user->email);
            $this->audit->log('auth.logout', $user, 'User signed out.', [], $user->id);

            // Session (SPA) authentication uses a TransientToken, which has no delete().
            $token = $user->currentAccessToken();
            if ($token instanceof PersonalAccessToken) {
                $token->delete();
            }
        }

        Auth::guard('web')->logout();

        if (request()->hasSession()) {
            request()->session()->invalidate();
            request()->session()->regenerateToken();
        }
    }

    /**
     * Always resolves without revealing whether the email exists.
     */
    public function sendPasswordResetLink(string $email): void
    {
        $email = Str::lower($email);

        $status = Password::sendResetLink(['email' => $email]);

        $this->audit->authEvent('password_reset_requested', null, $email, ['status' => $status]);
    }

    public function resetPassword(string $email, string $token, string $password): void
    {
        $status = Password::reset([
            'email' => Str::lower($email),
            'token' => $token,
            'password' => $password,
            'password_confirmation' => $password,
        ], function (User $user) use ($password) {
            $user->forceFill([
                'password' => Hash::make($password),
                'remember_token' => Str::random(60),
            ])->save();

            $user->tokens()->delete();

            $this->audit->authEvent('password_reset_completed', $user->id, $user->email);
            $this->audit->log('auth.password_reset', $user, 'Password was reset.', [], $user->id);

            event(new PasswordReset($user));
        });

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'email' => ['This password reset link is invalid or has expired.'],
            ]);
        }
    }

    public function verifyEmail(int $id, string $hash): User
    {
        $user = User::findOrFail($id);

        if (! hash_equals(sha1($user->email), $hash)) {
            throw new AccessDeniedHttpException('Invalid verification link.');
        }

        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
            $user->verificationState()->updateOrCreate(
                ['user_id' => $user->id],
                ['email_status' => 'verified', 'email_verified_at' => now()]
            );

            $this->audit->authEvent('email_verified', $user->id, $user->email);
            $this->audit->log('auth.email_verified', $user, 'Email address verified.', [], $user->id);

            event(new Verified($user));
        }

        return $user->fresh();
    }

    public function resendVerification(User $user): void
    {
        if ($user->hasVerifiedEmail()) {
            return;
        }

        $user->sendEmailVerificationNotification();
        $this->audit->authEvent('verification_resent', $user->id, $user->email);
    }

    private function establishSession(User $user, bool $remember): void
    {
        Auth::guard('web')->login($user, $remember);

        if (request()->hasSession()) {
            request()->session()->regenerate();
        }

        $user->forceFill(['last_login_at' => now()])->save();
    }
}
