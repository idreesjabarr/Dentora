<?php

namespace Tests\Feature\Auth;

use App\Models\Role;
use App\Models\User;
use App\Notifications\DentoraVerifyEmail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class EmailVerificationTest extends TestCase
{
    private function makeUser(): User
    {
        $user = User::factory()->unverified()->create(['email' => 'verify@example.com']);
        $user->roles()->attach(Role::where('slug', 'student')->firstOrFail()->id, ['assigned_at' => now()]);
        $user->verificationState()->create(['email_status' => 'unverified', 'professional_status' => 'not_applicable']);

        return $user;
    }

    public function test_signed_verification_link_verifies_the_email(): void
    {
        $user = $this->makeUser();

        $url = URL::temporarySignedRoute('api.auth.verify-email', now()->addHour(), [
            'id' => $user->id,
            'hash' => sha1($user->email),
        ]);

        $this->getJson($url)->assertOk()->assertJsonPath('success', true);

        $this->assertTrue($user->fresh()->hasVerifiedEmail());
        $this->assertDatabaseHas('account_verification_states', ['user_id' => $user->id, 'email_status' => 'verified']);
        $this->assertDatabaseHas('auth_events', ['user_id' => $user->id, 'event' => 'email_verified']);
    }

    public function test_tampered_or_expired_verification_link_is_rejected(): void
    {
        $user = $this->makeUser();

        $url = URL::temporarySignedRoute('api.auth.verify-email', now()->addHour(), [
            'id' => $user->id,
            'hash' => sha1($user->email),
        ]);

        $this->getJson($url.'tampered')->assertStatus(403);
        $this->assertFalse($user->fresh()->hasVerifiedEmail());

        $expired = URL::temporarySignedRoute('api.auth.verify-email', now()->subMinute(), [
            'id' => $user->id,
            'hash' => sha1($user->email),
        ]);
        $this->getJson($expired)->assertStatus(403);
    }

    public function test_unverified_user_can_request_a_new_verification_email(): void
    {
        Notification::fake();
        $user = $this->makeUser();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/auth/email/resend')
            ->assertOk();

        Notification::assertSentTo($user, DentoraVerifyEmail::class);
        $this->assertDatabaseHas('auth_events', ['user_id' => $user->id, 'event' => 'verification_resent']);
    }

    public function test_verification_email_links_to_frontend_with_id_and_hash(): void
    {
        Notification::fake();
        $user = $this->makeUser();

        $user->sendEmailVerificationNotification();

        Notification::assertSentTo($user, DentoraVerifyEmail::class, function (DentoraVerifyEmail $notification) use ($user) {
            $url = $notification->toMail($user)->actionUrl;

            return str_contains($url, '/verify-email?')
                && str_contains($url, 'id='.$user->id)
                && str_contains($url, 'hash='.sha1($user->email))
                && str_contains($url, 'signature=');
        });
    }
}
