<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    private function makeUser(string $accountType = 'student'): User
    {
        $user = User::factory()->unverified()->create([
            'email' => $accountType.'@example.com',
            'password' => Hash::make('Dentora!2026Secure'),
            'account_type' => $accountType,
        ]);

        $roleSlug = config('rbac.account_type_roles')[$accountType];
        $user->roles()->attach(Role::where('slug', $roleSlug)->firstOrFail()->id, ['assigned_at' => now()]);
        $user->profile()->create([
            'full_name' => $user->name,
            'university' => 'University of Sulaimani',
            'academic_year' => $accountType === 'student' ? 3 : null,
            'specialisation' => $accountType === 'student' ? null : 'Orthodontics',
            'qualifications' => $accountType === 'student' ? null : 'BDS, MSc',
            'country' => 'Iraq',
            'city' => 'Sulaymaniyah',
            'verification_status' => 'unverified',
        ]);
        $user->languagePreference()->create(['locale' => 'ku']);
        $user->verificationState()->create([
            'email_status' => 'unverified',
            'professional_status' => $accountType === 'student' ? 'not_applicable' : 'unverified',
        ]);

        return $user;
    }

    public function test_student_can_update_profile(): void
    {
        $user = $this->makeUser('student');

        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/v1/profile', [
                'full_name' => 'Lana Hassan Updated',
                'university' => 'University of Raparin',
                'academic_year' => 4,
                'country' => 'Iraq',
                'city' => 'Ranya',
            ])->assertOk()
            ->assertJsonPath('data.name', 'Lana Hassan Updated')
            ->assertJsonPath('data.profile.university', 'University of Raparin')
            ->assertJsonPath('data.profile.academicYear', 4);

        $this->assertDatabaseHas('user_profiles', ['user_id' => $user->id, 'city' => 'Ranya', 'academic_year' => 4]);
        $this->assertDatabaseHas('audit_logs', ['user_id' => $user->id, 'action' => 'profile.updated']);
    }

    public function test_profile_validation_depends_on_account_type(): void
    {
        $student = $this->makeUser('student');

        $this->actingAs($student, 'sanctum')
            ->patchJson('/api/v1/profile', [
                'full_name' => 'Lana Hassan',
                'university' => 'University of Raparin',
                'country' => 'Iraq',
                'city' => 'Ranya',
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['academic_year']);

        $dentist = $this->makeUser('dentist');

        $this->actingAs($dentist, 'sanctum')
            ->patchJson('/api/v1/profile', [
                'full_name' => 'Dr Karwan',
                'university' => 'Hawler Medical University',
                'specialisation' => '',
                'qualifications' => '',
                'country' => 'Iraq',
                'city' => 'Erbil',
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['specialisation', 'qualifications']);
    }

    public function test_language_preference_is_persisted(): void
    {
        $user = $this->makeUser('student');

        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/v1/preferences/language', ['locale' => 'ar'])
            ->assertOk()
            ->assertJsonPath('data.locale', 'ar');

        $this->assertDatabaseHas('user_language_preferences', ['user_id' => $user->id, 'locale' => 'ar']);

        $this->actingAs($user, 'sanctum')
            ->patchJson('/api/v1/preferences/language', ['locale' => 'fr'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['locale']);
    }

    public function test_profile_photo_can_be_uploaded_and_validated(): void
    {
        Storage::fake('public');
        $user = $this->makeUser('student');

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/profile/avatar', ['avatar' => UploadedFile::fake()->create('resume.pdf', 100, 'application/pdf')])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['avatar']);

        $response = $this->actingAs($user, 'sanctum')
            ->post('/api/v1/profile/avatar', ['avatar' => UploadedFile::fake()->image('photo.jpg', 400, 400)], ['Accept' => 'application/json'])
            ->assertOk();

        $path = $response->json('data.profile.avatarUrl');
        $this->assertNotNull($path);
        $fresh = $user->fresh();
        $this->assertNotNull($fresh->profile->avatar_path);
        Storage::disk('public')->assertExists($fresh->profile->avatar_path);
    }

    public function test_dentist_can_request_verification_but_student_cannot(): void
    {
        $dentist = $this->makeUser('dentist');

        $this->actingAs($dentist, 'sanctum')
            ->postJson('/api/v1/profile/request-verification')
            ->assertOk()
            ->assertJsonPath('data.profile.verificationStatus', 'pending')
            ->assertJsonPath('data.verification.professionalStatus', 'pending');

        $student = $this->makeUser('student');

        $this->actingAs($student, 'sanctum')
            ->postJson('/api/v1/profile/request-verification')
            ->assertStatus(403);
    }
}
