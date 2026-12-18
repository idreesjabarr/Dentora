<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class PublicProfileResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $profile = $this->profile;
        $mediaDisk = (string) config('filesystems.media_disk', 'public');

        return [
            'id' => $this->id,
            'fullName' => $profile?->full_name ?? $this->name,
            'username' => $profile?->username,
            'bio' => $profile?->bio,
            'professionalTitle' => $profile?->professional_title,
            'accountType' => $this->account_type,
            'specialisation' => $profile?->specialisation,
            'qualifications' => $profile?->qualifications,
            'university' => $profile?->university,
            'graduationYear' => $profile?->graduation_year,
            'academicYear' => $profile?->academic_year,
            'country' => $profile?->country,
            'city' => $profile?->city,
            'avatarUrl' => $profile?->avatar_path ? Storage::disk($mediaDisk)->url($profile->avatar_path) : null,
            'verified' => $profile?->verification_status === 'verified',
            'verificationStatus' => $profile?->verification_status ?? 'unverified',
            // Contact details are only exposed when the owner opted in to sharing them.
            'contactEmail' => $profile?->show_contact_email ? $profile->contact_email : null,
            'contactPhone' => $profile?->show_contact_phone ? $profile->contact_phone : null,
            'joinedAt' => $this->created_at?->toISOString(),
        ];
    }
}
