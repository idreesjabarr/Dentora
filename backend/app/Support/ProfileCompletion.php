<?php

namespace App\Support;

use App\Models\User;

class ProfileCompletion
{
    /**
     * Computes profile completeness from real stored fields. Never used as a badge.
     */
    public static function for(User $user): array
    {
        $profile = $user->profile;
        $fields = ['full_name', 'username', 'avatar', 'country', 'city'];

        if ($user->account_type === 'student') {
            $fields = array_merge($fields, ['university', 'academic_year']);
        } elseif (in_array($user->account_type, ['dentist', 'specialist'], true)) {
            $fields = array_merge($fields, ['university', 'specialisation', 'qualifications']);
        } elseif ($user->account_type === 'instructor') {
            $fields = array_merge($fields, ['specialisation', 'professional_title']);
        }

        $missing = [];
        foreach ($fields as $field) {
            $filled = match ($field) {
                'full_name' => (bool) ($profile?->full_name),
                'username' => (bool) ($profile?->username),
                'avatar' => (bool) ($profile?->avatar_path),
                'country' => (bool) ($profile?->country),
                'city' => (bool) ($profile?->city),
                'university' => (bool) ($profile?->university),
                'academic_year' => $profile?->academic_year !== null,
                'specialisation' => (bool) ($profile?->specialisation),
                'qualifications' => (bool) ($profile?->qualifications),
                'professional_title' => (bool) ($profile?->professional_title),
                default => true,
            };

            if (! $filled) {
                $missing[] = $field;
            }
        }

        $total = count($fields);
        $completed = $total - count($missing);

        return [
            'percent' => $total > 0 ? (int) round($completed / $total * 100) : 100,
            'completed' => $completed,
            'total' => $total,
            'missing' => $missing,
        ];
    }
}
