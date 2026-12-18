<?php

namespace App\Console\Commands;

use App\Models\Role;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

class SetupSuperAdmin extends Command
{
    protected $signature = 'dentora:setup-super-admin {--name=} {--email=}';

    protected $description = 'Securely create the first DENTORA Super Admin account (no default credentials exist).';

    public function handle(AuditService $audit): int
    {
        if (User::whereHas('roles', fn ($query) => $query->where('slug', 'super_admin'))->exists()) {
            $this->error('A Super Admin already exists. This setup command only provisions the first Super Admin.');
            $this->line('Use the admin panel or an artisan tinker session to manage additional administrators.');

            return self::FAILURE;
        }

        $name = $this->option('name') ?: $this->ask('Full name');
        $email = $this->option('email') ?: $this->ask('Email address');

        if (is_string($name) === false || trim((string) $name) === '') {
            $this->error('A name is required.');

            return self::FAILURE;
        }

        $password = getenv('DENTORA_SETUP_PASSWORD') ?: $this->secret('Password (minimum 12 characters, mixed case, number, symbol)');
        $confirmation = getenv('DENTORA_SETUP_PASSWORD') ?: $this->secret('Confirm password');

        $validator = Validator::make([
            'name' => $name,
            'email' => $email,
            'password' => $password,
            'password_confirmation' => $confirmation,
        ], [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'confirmed', Password::min(12)->mixedCase()->numbers()->symbols()],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $role = Role::where('slug', 'super_admin')->first();

        if (! $role) {
            $this->error('RBAC roles are missing. Run: php artisan db:seed');

            return self::FAILURE;
        }

        $user = DB::transaction(function () use ($name, $email, $password, $role) {
            $user = User::create([
                'name' => $name,
                'email' => strtolower($email),
                'password' => Hash::make($password),
                'account_type' => 'dentist',
                'status' => 'active',
                'email_verified_at' => now(),
            ]);

            $user->roles()->attach($role->id, ['assigned_at' => now()]);

            $user->profile()->create([
                'full_name' => $name,
                'verification_status' => 'unverified',
            ]);

            $user->languagePreference()->create(['locale' => 'ku']);

            $user->verificationState()->create([
                'email_status' => 'verified',
                'email_verified_at' => now(),
                'professional_status' => 'not_applicable',
            ]);

            return $user;
        });

        $audit->log('admin.super_admin_created', $user, 'First Super Admin provisioned via setup command.', [], $user->id);

        $this->info('Super Admin created: '.$user->email);
        $this->line('Sign in to the dashboard and open /admin. Change your password from the profile settings if needed.');

        return self::SUCCESS;
    }
}
