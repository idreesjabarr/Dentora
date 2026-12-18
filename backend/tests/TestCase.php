<?php

namespace Tests;

use App\Models\Role;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    protected string $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();

        // Make API test requests look like first-party SPA requests (Sanctum stateful).
        $this->withHeader('Referer', 'http://localhost:3000');
        $this->withHeader('Origin', 'http://localhost:3000');
    }

    protected function strongPassword(): string
    {
        return 'Dentora!2026Secure';
    }

    protected function asGuest(): static
    {
        $this->app['auth']->forgetGuards();

        return $this;
    }

    protected function makeAppUser(string $accountType = 'student', ?string $roleSlug = null, array $profileOverrides = []): User
    {
        $roleSlug ??= config('rbac.account_type_roles')[$accountType] ?? 'student';
        $email = Str::lower(Str::random(8)).'.'.bin2hex(random_bytes(3)).'@example.com';

        $user = User::factory()->create([
            'name' => 'Test '.ucfirst($accountType).' '.Str::random(4),
            'email' => $email,
            'password' => Hash::make($this->strongPassword()),
            'account_type' => $accountType,
            'status' => 'active',
        ]);

        $user->roles()->attach(Role::where('slug', $roleSlug)->firstOrFail()->id, ['assigned_at' => now()]);

        $profile = array_merge([
            'full_name' => $user->name,
            'university' => 'University of Sulaimani',
            'academic_year' => $accountType === 'student' ? 3 : null,
            'specialisation' => $accountType === 'student' ? null : 'Orthodontics',
            'qualifications' => in_array($accountType, ['dentist', 'specialist'], true) ? 'BDS, MSc' : null,
            'professional_title' => $accountType === 'instructor' ? 'Lecturer' : null,
            'country' => 'Iraq',
            'city' => 'Sulaymaniyah',
            'verification_status' => 'unverified',
        ], $profileOverrides);

        $user->profile()->create($profile);
        $user->languagePreference()->create(['locale' => 'ku']);
        $user->verificationState()->create([
            'email_status' => 'verified',
            'professional_status' => $accountType === 'student' ? 'not_applicable' : 'unverified',
        ]);

        return $user->fresh(['roles', 'profile']);
    }
}
