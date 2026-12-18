<?php

namespace App\Policies;

use App\Models\Post;
use App\Models\User;

class PostPolicy
{
    public function view(?User $user, Post $post): bool
    {
        if ($post->isPublished()) {
            return true;
        }

        if (! $user) {
            return false;
        }

        return $this->moderates($user) || (int) $post->user_id === (int) $user->id;
    }

    public function update(User $user, Post $post): bool
    {
        return (int) $post->user_id === (int) $user->id;
    }

    public function delete(User $user, Post $post): bool
    {
        return (int) $post->user_id === (int) $user->id || $this->moderates($user);
    }

    public function moderate(User $user, ?Post $post = null): bool
    {
        return $this->moderates($user);
    }

    private function moderates(User $user): bool
    {
        return $user->hasPermission('community.moderate');
    }
}
