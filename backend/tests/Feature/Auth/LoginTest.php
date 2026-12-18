<?php

namespace Tests\Feature\Auth;

use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class LoginTest extends TestCase
{
    private function makeUser(array $attributes = []): User
    {
        $user = User::factory()->create(array_merge([
            'email' => 'login@example.com',
            'password' => Hash::make('Dentora!2026Secure'),
            'account_type' => 'student',
            'status' => 'active',
        ], $attributes));

        $user->roles()->attach(Role::where('slug', 'student')->firstOrFail()->id, ['assigned_at' => now()]);

        return $user;
    }

    public function test_user_can_sign_in_with_valid_credentials(): void
    {
        $user = $this->makeUser();

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'login@example.com',
            'password' => 'Dentora!2026Secure',
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.email', 'login@example.com');

        $this->assertAuthenticatedAs($user);
        $this->assertNotNull($user->fresh()->last_login_at);
        $this->assertDatabaseHas('auth_events', ['user_id' => $user->id, 'event' => 'login']);
    }

    public function test_sign_in_fails_with_wrong_password_and_logs_attempt(): void
    {
        $user = $this->makeUser();

        $this->postJson('/api/v1/auth/login', [
            'email' => 'login@example.com',
            'password' => 'WrongPassword!123',
        ])->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonValidationErrors(['email']);

        $this->assertGuest();
        $this->assertDatabaseHas('auth_events', ['email' => 'login@example.com', 'event' => 'login_failed']);
    }

    public function test_suspended_account_cannot_sign_in(): void
    {
        $this->makeUser(['status' => 'suspended']);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'login@example.com',
            'password' => 'Dentora!2026Secure',
        ])->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN');

        $this->assertGuest();
    }

    public function test_sign_in_is_rate_limited_after_five_attempts(): void
    {
        $this->makeUser();

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => 'login@example.com',
                'password' => 'WrongPassword!123',
            ])->assertStatus(422);
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => 'login@example.com',
            'password' => 'WrongPassword!123',
        ])->assertStatus(429)
            ->assertJsonPath('error.code', 'TOO_MANY_REQUESTS');
    }

    public function test_authenticated_user_can_read_profile_and_sign_out(): void
    {
        $user = $this->makeUser();
        $user->profile()->create(['full_name' => $user->name, 'country' => 'Iraq', 'city' => 'Erbil']);
        $user->languagePreference()->create(['locale' => 'en']);
        $user->verificationState()->create(['email_status' => 'unverified', 'professional_status' => 'not_applicable']);

        $this->actingAs($user, 'sanctum');

        $this->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.email', 'login@example.com')
            ->assertJsonPath('data.locale', 'en');

        $this->postJson('/api/v1/auth/logout')
            ->assertOk()
            ->assertJsonPath('success', true);
    }

    public function test_stateful_session_logout_succeeds(): void
    {
        $user = $this->makeUser();

        $this->actingAs($user, 'web')
            ->postJson('/api/v1/auth/logout')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseHas('auth_events', ['user_id' => $user->id, 'event' => 'logout']);
    }

    public function test_unauthenticated_me_returns_consistent_401_envelope(): void
    {
        $this->getJson('/api/v1/me')
            ->assertStatus(401)
            ->assertJsonPath('success', false)
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }
}
