<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use App\Notifications\DentoraVerifyEmail;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DeploymentConfigTest extends TestCase
{
    private function makeUser(string $email = 'deploy@example.com'): User
    {
        $user = User::factory()->unverified()->create([
            'email' => $email,
            'password' => Hash::make('Dentora!2026Secure'),
            'account_type' => 'student',
        ]);

        $user->roles()->attach(Role::where('slug', 'student')->firstOrFail()->id, ['assigned_at' => now()]);
        $user->profile()->create([
            'full_name' => $user->name,
            'university' => 'University of Sulaimani',
            'academic_year' => 3,
            'country' => 'Iraq',
            'city' => 'Sulaymaniyah',
            'verification_status' => 'unverified',
        ]);
        $user->languagePreference()->create(['locale' => 'ku']);
        $user->verificationState()->create(['email_status' => 'unverified', 'professional_status' => 'not_applicable']);

        return $user;
    }

    public function test_health_endpoint_is_minimal_and_carries_security_headers(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertOk()
            ->assertJsonPath('data.status', 'ok')
            ->assertJsonPath('data.database', 'ok')
            ->assertJsonMissingPath('data.environment')
            ->assertJsonMissingPath('data.app_debug')
            ->assertJsonStructure(['data' => ['status', 'service', 'version', 'database', 'timestamp']])
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'DENY');

        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));
    }

    public function test_avatar_url_points_at_frontend_storage_proxy(): void
    {
        $user = $this->makeUser();
        $user->profile->update(['avatar_path' => 'avatars/example-avatar.jpg']);

        $frontend = rtrim((string) config('app.frontend_url'), '/');

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.profile.avatarUrl', $frontend.'/storage/avatars/example-avatar.jpg');
    }

    public function test_avatar_upload_uses_configured_avatar_disk(): void
    {
        Storage::fake('public');
        Storage::fake('s3');
        config(['filesystems.avatars_disk' => 's3']);

        $user = $this->makeUser();
        $file = UploadedFile::fake()->image('avatar.png', 64, 64);

        $this->actingAs($user, 'sanctum')
            ->post('/api/v1/profile/avatar', ['avatar' => $file])
            ->assertOk()
            ->assertJsonPath('data.profile.avatarUrl', fn ($value) => is_string($value) && str_contains($value, 'avatars/'));

        $path = $user->fresh()->profile->avatar_path;
        $this->assertNotNull($path);
        Storage::disk('s3')->assertExists($path);
        Storage::disk('public')->assertMissing($path);
    }

    public function test_avatar_upload_rejects_oversized_and_wrong_type_files(): void
    {
        Storage::fake('public');
        $user = $this->makeUser();

        $this->actingAs($user, 'sanctum')
            ->post('/api/v1/profile/avatar', [
                'avatar' => UploadedFile::fake()->create('avatar.pdf', 100, 'application/pdf'),
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['avatar']);

        $this->actingAs($user, 'sanctum')
            ->post('/api/v1/profile/avatar', [
                'avatar' => UploadedFile::fake()->image('big.jpg', 64, 64)->size(3000),
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['avatar']);
    }

    public function test_verification_email_link_uses_public_frontend_url_and_signed_api_url(): void
    {
        Notification::fake();
        $user = $this->makeUser();

        $user->sendEmailVerificationNotification();

        Notification::assertSentTo($user, DentoraVerifyEmail::class, function (DentoraVerifyEmail $notification) use ($user) {
            $url = $notification->toMail($user)->actionUrl;
            $parts = parse_url($url);

            return ($parts['host'] ?? null) === parse_url((string) config('app.frontend_url'), PHP_URL_HOST)
                && str_starts_with($url, rtrim((string) config('app.frontend_url'), '/').'/verify-email?')
                && str_contains($url, 'expires=')
                && str_contains($url, 'signature=')
                && str_contains($url, 'id='.$user->id);
        });
    }

    public function test_super_admin_setup_command_is_manual_and_single_use(): void
    {
        // Seeding creates roles/permissions only — never a default administrator.
        $this->assertDatabaseCount('users', 0);

        $password = 'DentoraAdmin!2026Strong';
        putenv('DENTORA_SETUP_PASSWORD='.$password);

        try {
            $this->artisan('dentora:setup-super-admin', [
                '--name' => 'Platform Owner',
                '--email' => 'owner@dentora.test',
            ])->assertSuccessful();

            $user = User::where('email', 'owner@dentora.test')->firstOrFail();
            $this->assertTrue($user->hasRole('super_admin'));
            $this->assertTrue(Hash::check($password, $user->password));
            $this->assertNotNull($user->email_verified_at);

            $this->artisan('dentora:setup-super-admin', [
                '--name' => 'Second Owner',
                '--email' => 'second@dentora.test',
            ])->assertFailed();

            $this->assertDatabaseMissing('users', ['email' => 'second@dentora.test']);
        } finally {
            putenv('DENTORA_SETUP_PASSWORD');
        }
    }
}
