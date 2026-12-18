<?php

namespace Tests\Feature\Auth;

use App\Models\Role;
use App\Models\User;
use App\Notifications\DentoraResetPassword;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    private function makeUser(): User
    {
        $user = User::factory()->create([
            'email' => 'reset@example.com',
            'password' => Hash::make('OldPassword!2026'),
        ]);
        $user->roles()->attach(Role::where('slug', 'student')->firstOrFail()->id, ['assigned_at' => now()]);

        return $user;
    }

    public function test_forgot_password_sends_reset_link_for_known_email(): void
    {
        Notification::fake();
        $user = $this->makeUser();

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'reset@example.com'])
            ->assertOk()
            ->assertJsonPath('success', true);

        Notification::assertSentTo($user, DentoraResetPassword::class);
        $this->assertDatabaseHas('auth_events', ['email' => 'reset@example.com', 'event' => 'password_reset_requested']);
        $this->assertDatabaseHas('password_reset_tokens', ['email' => 'reset@example.com']);
    }

    public function test_forgot_password_does_not_reveal_unknown_email(): void
    {
        Notification::fake();

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'unknown@example.com'])
            ->assertOk()
            ->assertJsonPath('success', true);

        Notification::assertNothingSent();
    }

    public function test_password_can_be_reset_with_valid_token(): void
    {
        Notification::fake();
        $user = $this->makeUser();
        $token = Password::broker()->createToken($user);

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $token,
            'email' => 'reset@example.com',
            'password' => 'NewPassword!2026',
            'password_confirmation' => 'NewPassword!2026',
        ])->assertOk()->assertJsonPath('success', true);

        $this->assertTrue(Hash::check('NewPassword!2026', $user->fresh()->password));
        $this->assertDatabaseHas('auth_events', ['user_id' => $user->id, 'event' => 'password_reset_completed']);
        $this->assertDatabaseHas('audit_logs', ['user_id' => $user->id, 'action' => 'auth.password_reset']);
    }

    public function test_password_reset_rejects_invalid_token_and_weak_password(): void
    {
        $this->makeUser();

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'invalid-token',
            'email' => 'reset@example.com',
            'password' => 'NewPassword!2026',
            'password_confirmation' => 'NewPassword!2026',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['email']);

        $token = Password::broker()->createToken(User::where('email', 'reset@example.com')->firstOrFail());

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $token,
            'email' => 'reset@example.com',
            'password' => 'weak',
            'password_confirmation' => 'weak',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['password']);
    }
}
