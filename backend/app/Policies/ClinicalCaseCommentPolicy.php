<?php

namespace App\Policies;

use App\Models\ClinicalCaseComment;
use App\Models\User;

class ClinicalCaseCommentPolicy
{
    public function update(User $user, ClinicalCaseComment $comment): bool
    {
        return (int) $comment->user_id === (int) $user->id && $comment->status === ClinicalCaseComment::STATUS_PUBLISHED;
    }

    public function delete(User $user, ClinicalCaseComment $comment): bool
    {
        return (int) $comment->user_id === (int) $user->id || $this->moderates($user);
    }

    public function moderate(User $user): bool
    {
        return $this->moderates($user);
    }

    private function moderates(User $user): bool
    {
        return $user->hasPermission('cases.moderate_comments') || $user->hasPermission('cases.manage_all');
    }
}
