<?php

namespace App\Http\Resources;

use App\Support\ProfileCompletion;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $this->loadMissing(['roles.permissions', 'profile', 'languagePreference', 'verificationState']);

        $profile = $this->profile;
        $avatarUrl = null;

        if ($profile?->avatar_path) {
            $avatarUrl = Storage::disk((string) config('filesystems.avatars_disk', 'public'))
                ->url($profile->avatar_path);
        }

        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'accountType' => $this->account_type,
            'status' => $this->status,
            'emailVerified' => $this->email_verified_at !== null,
            'emailVerifiedAt' => $this->email_verified_at?->toISOString(),
            'locale' => $this->languagePreference?->locale ?? 'ku',
            'roles' => $this->roles->map(fn ($role) => [
                'slug' => $role->slug,
                'name' => $role->name,
                'isAdministrative' => $role->is_administrative,
            ])->values(),
            'permissions' => $this->permissionSlugs(),
            'profile' => $profile ? [
                'fullName' => $profile->full_name,
                'username' => $profile->username,
                'bio' => $profile->bio,
                'professionalTitle' => $profile->professional_title,
                'university' => $profile->university,
                'academicYear' => $profile->academic_year,
                'graduationYear' => $profile->graduation_year,
                'specialisation' => $profile->specialisation,
                'qualifications' => $profile->qualifications,
                'country' => $profile->country,
                'city' => $profile->city,
                'contactEmail' => $profile->contact_email,
                'contactPhone' => $profile->contact_phone,
                'showContactEmail' => (bool) $profile->show_contact_email,
                'showContactPhone' => (bool) $profile->show_contact_phone,
                'avatarUrl' => $avatarUrl,
                'verificationStatus' => $profile->verification_status,
                'verificationNote' => $profile->verification_note,
                'reviewedAt' => $profile->reviewed_at?->toISOString(),
            ] : null,
            'profileCompletion' => ProfileCompletion::for($this->resource),
            'verification' => [
                'emailStatus' => $this->verificationState?->email_status ?? ($this->email_verified_at ? 'verified' : 'unverified'),
                'professionalStatus' => $this->verificationState?->professional_status ?? 'not_applicable',
            ],
            'lastLoginAt' => $this->last_login_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
        ];
    }
}
