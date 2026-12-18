<?php

namespace App\Policies;

use App\Models\ClinicalCase;
use App\Models\User;

class ClinicalCasePolicy
{
    public function view(?User $user, ClinicalCase $case): bool
    {
        if ($case->isPublished()) {
            return true;
        }

        if (! $user) {
            return false;
        }

        if ((int) $case->author_id === (int) $user->id) {
            return true;
        }

        if ($user->hasPermission('cases.manage_all') || $user->hasPermission('cases.publish')) {
            return true;
        }

        return $this->isAuthorizedReviewer($user, $case);
    }

    public function update(User $user, ClinicalCase $case): bool
    {
        if ($user->hasPermission('cases.manage_all')) {
            return true;
        }

        return (int) $case->author_id === (int) $user->id && $case->isAuthorEditable();
    }

    public function delete(User $user, ClinicalCase $case): bool
    {
        if ($user->hasPermission('cases.manage_all')) {
            return true;
        }

        return (int) $case->author_id === (int) $user->id && $case->status === ClinicalCase::STATUS_DRAFT;
    }

    public function submit(User $user, ClinicalCase $case): bool
    {
        return (int) $case->author_id === (int) $user->id
            && in_array($case->status, [ClinicalCase::STATUS_DRAFT, ClinicalCase::STATUS_REVISION_REQUESTED, ClinicalCase::STATUS_REJECTED], true);
    }

    public function archive(User $user, ClinicalCase $case): bool
    {
        if ($user->hasPermission('cases.manage_all')) {
            return true;
        }

        return (int) $case->author_id === (int) $user->id;
    }

    public function manageMedia(User $user, ClinicalCase $case): bool
    {
        if ($user->hasPermission('cases.manage_all')) {
            return true;
        }

        return (int) $case->author_id === (int) $user->id && $case->isAuthorEditable();
    }

    /**
     * May this user review/approve/reject/request-revision on this case?
     * Authors may never review their own case, even when they hold a reviewer role.
     */
    public function review(User $user, ClinicalCase $case): bool
    {
        if ((int) $case->author_id === (int) $user->id) {
            return false;
        }

        return $this->isAuthorizedReviewer($user, $case);
    }

    /**
     * Publishing and unpublishing require the dedicated publish permission and
     * are never allowed on a case the user authored.
     */
    public function publish(User $user, ClinicalCase $case): bool
    {
        if ((int) $case->author_id === (int) $user->id) {
            return false;
        }

        return $user->hasPermission('cases.publish');
    }

    public function assignReviewer(User $user, ?ClinicalCase $case = null): bool
    {
        return $user->hasPermission('cases.manage_all');
    }

    public function moderateComments(User $user): bool
    {
        return $user->hasPermission('cases.moderate_comments') || $user->hasPermission('cases.manage_all');
    }

    public function manageTaxonomy(User $user): bool
    {
        return $user->hasPermission('cases.manage_taxonomy') || $user->hasPermission('cases.manage_all');
    }

    /**
     * An instructor is authorized for a case when they are explicitly assigned to
     * it, or when the case's specialty matches their declared specialisation.
     * Administrators (cases.manage_all / cases.publish) are authorized everywhere.
     */
    public function isAuthorizedReviewer(User $user, ClinicalCase $case): bool
    {
        if ($user->hasPermission('cases.manage_all') || $user->hasPermission('cases.publish')) {
            return true;
        }

        if (! $user->hasPermission('cases.review')) {
            return false;
        }

        $assigned = $case->reviewerAssignments()->where('reviewer_id', $user->id)->exists();
        if ($assigned) {
            return true;
        }

        $specialisation = trim((string) ($user->profile?->specialisation ?? ''));
        $specialty = $case->specialty;

        if ($specialisation === '' || ! $specialty) {
            return false;
        }

        $needle = mb_strtolower($specialisation);
        foreach ([$specialty->name_en, $specialty->name_ku, $specialty->name_ar, $specialty->slug] as $label) {
            if (! is_string($label) || trim($label) === '') {
                continue;
            }
            $haystack = mb_strtolower(str_replace(['-', '_'], ' ', $label));
            $normalizedNeedle = str_replace(['-', '_'], ' ', $needle);
            if ($haystack === $normalizedNeedle || str_contains($haystack, $normalizedNeedle) || str_contains($normalizedNeedle, $haystack)) {
                return true;
            }
        }

        return false;
    }
}
