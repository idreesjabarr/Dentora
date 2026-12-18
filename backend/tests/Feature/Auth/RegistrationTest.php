<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Notifications\DentoraVerifyEmail;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    public function test_student_can_register_and_receives_verification_email(): void
    {
        Notification::fake();

        $response = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Lana Hassan',
            'email' => 'lana@example.com',
            'password' => $this->strongPassword(),
            'password_confirmation' => $this->strongPassword(),
            'account_type' => 'student',
            'university' => 'University of Sulaimani',
            'academic_year' => 3,
            'country' => 'Iraq',
            'city' => 'Sulaymaniyah',
            'locale' => 'ku',
        ]);

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.email', 'lana@example.com')
            ->assertJsonPath('data.accountType', 'student')
            ->assertJsonPath('data.locale', 'ku')
            ->assertJsonPath('data.roles.0.slug', 'student')
            ->assertJsonPath('data.profile.verificationStatus', 'unverified')
            ->assertJsonPath('data.profile.verificationStatus', 'unverified');

        $user = User::where('email', 'lana@example.com')->firstOrFail();

        $this->assertTrue(password_verify($this->strongPassword(), $user->password));
        $this->assertSame('student', $user->account_type);
        $this->assertNull($user->email_verified_at);
        $this->assertDatabaseHas('user_profiles', ['user_id' => $user->id, 'university' => 'University of Sulaimani', 'academic_year' => 3]);
        $this->assertDatabaseHas('user_language_preferences', ['user_id' => $user->id, 'locale' => 'ku']);
        $this->assertDatabaseHas('account_verification_states', ['user_id' => $user->id, 'email_status' => 'unverified', 'professional_status' => 'not_applicable']);
        $this->assertDatabaseHas('auth_events', ['user_id' => $user->id, 'event' => 'register']);
        Notification::assertSentTo($user, DentoraVerifyEmail::class);
    }

    public function test_dentist_registration_requires_professional_fields_and_is_not_auto_verified(): void
    {
        Notification::fake();

        $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Dr Karwan Ali',
            'email' => 'dr.karwan@example.com',
            'password' => $this->strongPassword(),
            'password_confirmation' => $this->strongPassword(),
            'account_type' => 'dentist',
            'country' => 'Iraq',
            'city' => 'Erbil',
        ])->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('error.code', 'VALIDATION_ERROR')
            ->assertJsonValidationErrors(['university', 'specialisation', 'qualifications']);

        $response = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Dr Karwan Ali',
            'email' => 'dr.karwan@example.com',
            'password' => $this->strongPassword(),
            'password_confirmation' => $this->strongPassword(),
            'account_type' => 'dentist',
            'university' => 'Hawler Medical University',
            'specialisation' => 'Endodontics',
            'qualifications' => 'BDS, MSc Endodontics',
            'country' => 'Iraq',
            'city' => 'Erbil',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.roles.0.slug', 'dentist')
            ->assertJsonPath('data.profile.verificationStatus', 'unverified')
            ->assertJsonPath('data.verification.professionalStatus', 'unverified');

        $user = User::where('email', 'dr.karwan@example.com')->firstOrFail();
        $this->assertFalse($user->isAdministrative());
        $this->assertTrue($user->hasRole('dentist'));
    }

    public function test_specialist_registers_on_dentist_role_with_specialist_account_type(): void
    {
        Notification::fake();

        $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Dr Sara Ahmed',
            'email' => 'sara.specialist@example.com',
            'password' => $this->strongPassword(),
            'password_confirmation' => $this->strongPassword(),
            'account_type' => 'specialist',
            'university' => 'University of Baghdad',
            'specialisation' => 'Oral Surgery',
            'qualifications' => 'BDS, PhD',
            'country' => 'Iraq',
            'city' => 'Baghdad',
        ])->assertCreated()
            ->assertJsonPath('data.accountType', 'specialist')
            ->assertJsonPath('data.roles.0.slug', 'dentist');
    }

    public function test_registration_validation_rejects_weak_password_duplicate_email_and_missing_fields(): void
    {
        $payload = [
            'full_name' => 'Test User',
            'email' => 'student@example.com',
            'password' => 'short',
            'password_confirmation' => 'short',
            'account_type' => 'student',
            'university' => 'Test University',
            'academic_year' => 2,
            'country' => 'Iraq',
            'city' => 'Duhok',
        ];

        $this->postJson('/api/v1/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['password']);

        $payload['password'] = $this->strongPassword();
        $payload['password_confirmation'] = $this->strongPassword();
        $payload['email'] = 'invalid-email';
        $payload['account_type'] = 'super_admin';

        $this->postJson('/api/v1/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email', 'account_type']);

        $payload['email'] = 'unique@example.com';
        $payload['account_type'] = 'student';
        $payload['academic_year'] = 9;

        $this->postJson('/api/v1/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['academic_year']);
    }
}
