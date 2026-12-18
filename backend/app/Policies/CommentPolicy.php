<?php

namespace App\Policies;

use App\Models\Comment;
use App\Models\User;

class CommentPolicy
{
    public function update(User $user, Comment $comment): bool
    {
        return (int) $comment->user_id === (int) $user->id;
    }

    public function delete(User $user, Comment $comment): bool
    {
        return (int) $comment->user_id === (int) $user->id || $this->moderates($user);
    }

    public function moderate(User $user, ?Comment $comment = null): bool
    {
        return $this->moderates($user);
    }

    private function moderates(User $user): bool
    {
        return $user->hasPermission('community.moderate');
    }
}
