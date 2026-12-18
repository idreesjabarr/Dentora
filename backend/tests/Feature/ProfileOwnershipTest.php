<?php

namespace Tests\Feature;

use App\Models\Role;
use Tests\TestCase;

class ProfileOwnershipTest extends TestCase
{
    private function basePayload(array $overrides = []): array
    {
        return array_merge([
            'full_name' => 'Lana Hassan',
            'university' => 'University of Raparin',
            'academic_year' => 4,
            'country' => 'Iraq',
            'city' => 'Ranya',
        ], $overrides);
    }

    public function test_student_can_update_extended_profile_fields(): void
    {
        $student = $this->makeAppUser('student');

        $response = $this->actingAs($student, 'sanctum')->patchJson('/api/v1/profile', $this->basePayload([
            'username' => 'Lana.Dental',
            'bio' => 'Dental student interested in orthodontics.',
            'professional_title' => 'Student member',
            'graduation_year' => 2027,
            'contact_email' => 'lana.contact@example.com',
            'contact_phone' => '+964 770 123 4567',
            'show_contact_email' => true,
            'show_contact_phone' => false,
        ]));

        $response->assertOk()
            ->assertJsonPath('data.profile.username', 'lana.dental')
            ->assertJsonPath('data.profile.bio', 'Dental student interested in orthodontics.')
            ->assertJsonPath('data.profile.professionalTitle', 'Student member')
            ->assertJsonPath('data.profile.graduationYear', 2027)
            ->assertJsonPath('data.profile.contactEmail', 'lana.contact@example.com')
            ->assertJsonPath('data.profile.showContactEmail', true)
            ->assertJsonPath('data.profile.showContactPhone', false);

        $this->assertDatabaseHas('user_profiles', [
            'user_id' => $student->id,
            'username' => 'lana.dental',
            'graduation_year' => 2027,
            'show_contact_email' => true,
        ]);
        $this->assertDatabaseHas('audit_logs', ['user_id' => $student->id, 'action' => 'profile.updated']);
    }

    public function test_username_validation_and_uniqueness(): void
    {
        $first = $this->makeAppUser('student');
        $second = $this->makeAppUser('student');

        $this->actingAs($first, 'sanctum')->patchJson('/api/v1/profile', $this->basePayload(['username' => 'valid_user.1']))
            ->assertOk();

        $this->actingAs($second, 'sanctum')->patchJson('/api/v1/profile', $this->basePayload(['username' => 'valid_user.1']))
            ->assertStatus(422)->assertJsonValidationErrors(['username']);

        $this->actingAs($second, 'sanctum')->patchJson('/api/v1/profile', $this->basePayload(['username' => 'Bad Name!']))
            ->assertStatus(422)->assertJsonValidationErrors(['username']);
    }

    public function test_role_account_type_and_status_cannot_be_mass_assigned(): void
    {
        $student = $this->makeAppUser('student');
        $adminRole = Role::where('slug', 'admin')->firstOrFail();

        $this->actingAs($student, 'sanctum')->patchJson('/api/v1/profile', $this->basePayload([
            'account_type' => 'instructor',
            'status' => 'suspended',
            'roles' => ['admin'],
            'permissions' => ['*'],
            'verification_status' => 'verified',
            'email' => 'hacked@example.com',
        ]))->assertOk();

        $fresh = $student->fresh(['roles', 'profile']);
        $this->assertSame('student', $fresh->account_type);
        $this->assertSame('active', $fresh->status);
        $this->assertSame('unverified', $fresh->profile->verification_status);
        $this->assertFalse($fresh->roles->contains('slug', 'admin'));
        $this->assertFalse($fresh->roles()->where('role_id', $adminRole->id)->exists());
        $this->assertNotSame('hacked@example.com', $fresh->email);
    }

    public function test_public_profile_respects_contact_privacy_and_never_exposes_email(): void
    {
        $dentist = $this->makeAppUser('dentist', null, [
            'verification_status' => 'verified',
            'username' => 'dr.karwan',
            'contact_email' => 'clinic@example.com',
            'contact_phone' => '+9647700000000',
            'show_contact_email' => false,
            'show_contact_phone' => false,
            'bio' => 'General dentist',
        ]);

        $this->getJson('/api/v1/profiles/dr.karwan')
            ->assertOk()
            ->assertJsonPath('data.fullName', $dentist->profile->full_name)
            ->assertJsonPath('data.verified', true)
            ->assertJsonPath('data.contactEmail', null)
            ->assertJsonPath('data.contactPhone', null)
            ->assertJsonMissingPath('data.email');

        $this->actingAs($dentist, 'sanctum')->patchJson('/api/v1/profile', [
            'full_name' => $dentist->profile->full_name,
            'university' => $dentist->profile->university,
            'specialisation' => $dentist->profile->specialisation,
            'qualifications' => $dentist->profile->qualifications,
            'country' => 'Iraq',
            'city' => 'Sulaymaniyah',
            'username' => 'dr.karwan',
            'contact_email' => 'clinic@example.com',
            'contact_phone' => '+9647700000000',
            'show_contact_email' => true,
            'show_contact_phone' => true,
        ])->assertOk();

        $this->getJson('/api/v1/profiles/dr.karwan')
            ->assertOk()
            ->assertJsonPath('data.contactEmail', 'clinic@example.com')
            ->assertJsonPath('data.contactPhone', '+9647700000000');

        $this->getJson('/api/v1/profiles/does-not-exist')->assertStatus(404);
    }

    public function test_profile_completion_indicator_reflects_missing_fields(): void
    {
        $student = $this->makeAppUser('student');

        $before = $this->actingAs($student, 'sanctum')->getJson('/api/v1/me')->assertOk();
        $beforePercent = $before->json('data.profileCompletion.percent');
        $this->assertContains('username', $before->json('data.profileCompletion.missing'));

        $after = $this->actingAs($student, 'sanctum')->patchJson('/api/v1/profile', $this->basePayload([
            'username' => 'complete.student',
            'bio' => 'Ready to learn',
            'professional_title' => 'Dental student',
        ]))->assertOk();

        $this->assertGreaterThan($beforePercent, $after->json('data.profileCompletion.percent'));
        $this->assertNotContains('username', $after->json('data.profileCompletion.missing'));
    }

    public function test_editing_a_verified_professional_profile_returns_it_to_review(): void
    {
        $dentist = $this->makeAppUser('dentist', null, ['verification_status' => 'verified']);

        $this->actingAs($dentist, 'sanctum')->patchJson('/api/v1/profile', [
            'full_name' => $dentist->profile->full_name,
            'university' => 'Hawler Medical University',
            'specialisation' => 'Endodontics',
            'qualifications' => 'BDS, MSc',
            'country' => 'Iraq',
            'city' => 'Erbil',
        ])->assertOk()
            ->assertJsonPath('data.profile.verificationStatus', 'pending')
            ->assertJsonPath('data.verification.professionalStatus', 'pending');
    }
}
