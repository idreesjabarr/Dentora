<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class ProfileService
{
    public function __construct(private readonly AuditService $audit) {}

    public function update(User $user, array $data): User
    {
        $profile = $user->profile()->firstOrCreate(['user_id' => $user->id], ['full_name' => $user->name]);

        $attributes = [
            'full_name' => $data['full_name'],
            'university' => $data['university'] ?? null,
            'academic_year' => $data['academic_year'] ?? null,
            'specialisation' => $data['specialisation'] ?? null,
            'qualifications' => $data['qualifications'] ?? null,
            'country' => $data['country'],
            'city' => $data['city'],
        ];

        $optional = [
            'username', 'bio', 'professional_title', 'graduation_year',
            'contact_email', 'contact_phone', 'show_contact_email', 'show_contact_phone',
        ];

        foreach ($optional as $field) {
            if (array_key_exists($field, $data)) {
                $value = $data[$field];
                if ($field === 'username' && is_string($value) && $value !== '') {
                    $value = Str::lower($value);
                }
                $attributes[$field] = $value;
            }
        }

        // Changing core professional details of an already-verified profile returns it to review.
        $verificationReset = false;
        if ($profile->verification_status === 'verified'
            && $profile->fill($attributes)->isDirty(['specialisation', 'qualifications', 'university', 'full_name', 'professional_title'])) {
            $attributes['verification_status'] = 'pending';
            $profile->verification_status = 'pending';
            $verificationReset = true;
        }

        $profile->fill($attributes);
        $profile->save();

        $user->forceFill(['name' => $data['full_name']])->save();

        if ($verificationReset) {
            $user->verificationState()->update(['professional_status' => 'pending']);
        }

        $this->audit->log('profile.updated', $user, 'Profile details updated.', [
            'fields' => array_keys($attributes),
            'verification_reset' => $verificationReset,
        ], $user->id);

        return $user->fresh();
    }

    public function updateAvatar(User $user, UploadedFile $file): User
    {
        $profile = $user->profile;
        $disk = (string) config('filesystems.avatars_disk', 'public');

        $previous = $profile?->avatar_path;
        $path = $file->store('avatars', $disk);

        $profile->update(['avatar_path' => $path]);

        if ($previous && $previous !== $path) {
            Storage::disk($disk)->delete($previous);
        }

        $this->audit->log('profile.avatar_updated', $user, 'Profile photo updated.', [], $user->id);

        return $user->fresh();
    }

    public function requestVerification(User $user): User
    {
        if (! in_array($user->account_type, config('rbac.roles_requiring_verification'), true)) {
            throw new AccessDeniedHttpException('Professional verification is only available to dental professionals and instructors.');
        }

        $profile = $user->profile;

        if (in_array($profile->verification_status, ['pending', 'verified'], true)) {
            return $user;
        }

        if (! $profile->specialisation || ! $profile->university) {
            throw new AccessDeniedHttpException('Complete your professional details before requesting verification.');
        }

        $profile->update([
            'verification_status' => 'pending',
            'verification_note' => null,
        ]);

        $user->verificationState()->updateOrCreate(
            ['user_id' => $user->id],
            ['professional_status' => 'pending']
        );

        $this->audit->log('profile.verification_requested', $user, 'Professional verification requested.', [], $user->id);

        return $user->fresh();
    }
}
