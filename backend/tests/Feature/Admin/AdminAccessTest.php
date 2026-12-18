<?php

namespace Tests\Feature\Admin;

use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminAccessTest extends TestCase
{
    private function makeUser(string $roleSlug, string $email): User
    {
        $user = User::factory()->create([
            'email' => $email,
            'password' => Hash::make('Dentora!2026Secure'),
            'account_type' => $roleSlug === 'student' ? 'student' : 'dentist',
        ]);

        $user->roles()->attach(Role::where('slug', $roleSlug)->firstOrFail()->id, ['assigned_at' => now()]);
        $user->profile()->create([
            'full_name' => $user->name,
            'university' => 'University of Sulaimani',
            'specialisation' => $roleSlug === 'student' ? null : 'Endodontics',
            'qualifications' => $roleSlug === 'student' ? null : 'BDS',
            'country' => 'Iraq',
            'city' => 'Sulaymaniyah',
            'verification_status' => 'unverified',
        ]);
        $user->languagePreference()->create(['locale' => 'ku']);
        $user->verificationState()->create([
            'email_status' => 'verified',
            'professional_status' => $roleSlug === 'student' ? 'not_applicable' : 'unverified',
        ]);

        return $user;
    }

    public function test_student_is_forbidden_from_admin_endpoints(): void
    {
        $student = $this->makeUser('student', 'student-admin-test@example.com');

        $this->actingAs($student, 'sanctum')->getJson('/api/v1/admin/overview')
            ->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');

        $this->actingAs($student, 'sanctum')->getJson('/api/v1/admin/users')
            ->assertStatus(403);
    }

    public function test_moderator_can_view_overview_and_users_but_cannot_manage_roles(): void
    {
        $moderator = $this->makeUser('moderator', 'moderator@example.com');
        $target = $this->makeUser('student', 'target@example.com');

        $this->actingAs($moderator, 'sanctum')->getJson('/api/v1/admin/overview')
            ->assertOk()
            ->assertJsonPath('data.users.total', 2);

        $this->actingAs($moderator, 'sanctum')->getJson('/api/v1/admin/users')
            ->assertOk()
            ->assertJsonPath('meta.total', 2);

        $this->actingAs($moderator, 'sanctum')
            ->patchJson('/api/v1/admin/users/'.$target->id.'/role', ['role' => 'instructor'])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN');
    }

    public function test_admin_can_assign_non_administrative_role_but_not_super_admin(): void
    {
        $admin = $this->makeUser('admin', 'admin@example.com');
        $target = $this->makeUser('student', 'student2@example.com');

        $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/v1/admin/users/'.$target->id.'/role', ['role' => 'instructor'])
            ->assertOk()
            ->assertJsonPath('data.roles.0.slug', 'instructor');

        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.user_role_updated', 'auditable_id' => (string) $target->id]);

        $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/v1/admin/users/'.$target->id.'/role', ['role' => 'super_admin'])
            ->assertStatus(403);

        $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/v1/admin/users/'.$target->id.'/role', ['role' => 'admin'])
            ->assertStatus(403);
    }

    public function test_super_admin_can_assign_roles_and_is_not_locked_out(): void
    {
        $superAdmin = $this->makeUser('super_admin', 'super@example.com');
        $target = $this->makeUser('student', 'student3@example.com');

        $this->actingAs($superAdmin, 'sanctum')
            ->patchJson('/api/v1/admin/users/'.$target->id.'/role', ['role' => 'admin'])
            ->assertOk()
            ->assertJsonPath('data.roles.0.slug', 'admin');

        $this->actingAs($superAdmin, 'sanctum')
            ->patchJson('/api/v1/admin/users/'.$superAdmin->id.'/role', ['role' => 'student'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['role']);

        $this->actingAs($superAdmin, 'sanctum')->getJson('/api/v1/admin/roles')
            ->assertOk()
            ->assertJsonCount(6, 'data');

        $this->actingAs($superAdmin, 'sanctum')->getJson('/api/v1/admin/audit-logs')
            ->assertOk()
            ->assertJsonPath('success', true);
    }

    public function test_admin_can_approve_or_reject_professional_verification(): void
    {
        $admin = $this->makeUser('admin', 'verifier@example.com');
        $dentist = $this->makeUser('dentist', 'dentist-verify@example.com');
        $dentist->profile->update(['verification_status' => 'pending']);
        $dentist->verificationState->update(['professional_status' => 'pending']);

        $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/v1/admin/users/'.$dentist->id.'/verification', [
                'decision' => 'approved',
                'note' => 'Credentials checked.',
            ])->assertOk()
            ->assertJsonPath('data.profile.verificationStatus', 'verified')
            ->assertJsonPath('data.verification.professionalStatus', 'verified');

        $this->assertDatabaseHas('user_profiles', [
            'user_id' => $dentist->id,
            'verification_status' => 'verified',
            'reviewed_by' => $admin->id,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->patchJson('/api/v1/admin/users/'.$dentist->id.'/verification', [
                'decision' => 'rejected',
                'note' => 'Incomplete documents.',
            ])->assertOk()
            ->assertJsonPath('data.profile.verificationStatus', 'rejected');

        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.verification_verified']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.verification_rejected']);
    }

    public function test_first_super_admin_setup_command_provisions_one_and_refuses_a_second(): void
    {
        putenv('DENTORA_SETUP_PASSWORD=DentoraSetup!2026Strong');

        $this->artisan('dentora:setup-super-admin', [
            '--name' => 'Platform Owner',
            '--email' => 'owner@example.com',
        ])->assertSuccessful();

        putenv('DENTORA_SETUP_PASSWORD');

        $owner = User::where('email', 'owner@example.com')->firstOrFail();
        $this->assertTrue($owner->hasRole('super_admin'));
        $this->assertTrue($owner->hasVerifiedEmail());
        $this->assertTrue(Hash::check('DentoraSetup!2026Strong', $owner->password));
        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.super_admin_created']);

        $this->artisan('dentora:setup-super-admin', [
            '--name' => 'Second Owner',
            '--email' => 'second@example.com',
        ])->assertFailed();
    }
}
