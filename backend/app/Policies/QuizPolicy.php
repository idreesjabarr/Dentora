<?php

namespace App\Policies;

use App\Models\Quiz;
use App\Models\User;

class QuizPolicy
{
    public function view(?User $user, Quiz $quiz): bool
    {
        if ($quiz->isPublished()) {
            return true;
        }

        if (! $user) {
            return false;
        }

        return $this->manage($user, $quiz);
    }

    public function update(User $user, Quiz $quiz): bool
    {
        return $this->manage($user, $quiz);
    }

    public function delete(User $user, Quiz $quiz): bool
    {
        return $this->manage($user, $quiz);
    }

    public function manageQuestions(User $user, Quiz $quiz): bool
    {
        return $this->manage($user, $quiz);
    }

    public function viewStats(User $user, Quiz $quiz): bool
    {
        return $this->manage($user, $quiz);
    }

    private function manage(User $user, Quiz $quiz): bool
    {
        if ($user->hasPermission('quizzes.manage_all')) {
            return true;
        }

        return $user->hasPermission('quizzes.manage') && (int) $quiz->creator_id === (int) $user->id;
    }
}
