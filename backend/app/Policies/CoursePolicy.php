<?php

namespace App\Policies;

use App\Models\Course;
use App\Models\User;

class CoursePolicy
{
    public function view(?User $user, Course $course): bool
    {
        if ($course->isPublished()) {
            return true;
        }

        if (! $user) {
            return false;
        }

        return $this->manageAll($user) || $this->owns($user, $course);
    }

    public function update(User $user, Course $course): bool
    {
        return $this->manageAll($user) || $this->owns($user, $course);
    }

    public function delete(User $user, Course $course): bool
    {
        return $this->update($user, $course);
    }

    public function manageContent(User $user, Course $course): bool
    {
        return $this->update($user, $course);
    }

    public function enroll(User $user, Course $course): bool
    {
        return $course->isPublished();
    }

    private function manageAll(User $user): bool
    {
        return $user->hasPermission('academy.courses.manage_all');
    }

    private function owns(User $user, Course $course): bool
    {
        return $user->hasPermission('academy.courses.manage') && (int) $course->instructor_id === (int) $user->id;
    }
}
