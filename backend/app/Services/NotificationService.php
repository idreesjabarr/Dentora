<?php

namespace App\Services;

use App\Models\User;
use App\Notifications\PlatformNotification;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Notifications\DatabaseNotification;

class NotificationService
{
    public function send(User $user, string $kind, string $title, string $body, ?string $url = null, array $params = []): void
    {
        $user->notify(new PlatformNotification($kind, $title, $body, $url, $params));
    }

    public function listFor(User $user, array $filters): LengthAwarePaginator
    {
        return $user->notifications()
            ->when(($filters['filter'] ?? null) === 'unread', fn ($query) => $query->whereNull('read_at'))
            ->orderByDesc('created_at')
            ->paginate(min((int) ($filters['per_page'] ?? 20), 50))
            ->withQueryString();
    }

    public function unreadCount(User $user): int
    {
        return $user->unreadNotifications()->count();
    }

    public function markRead(User $user, string $notificationId): DatabaseNotification
    {
        /** @var DatabaseNotification $notification */
        $notification = $user->notifications()->whereKey($notificationId)->firstOrFail();

        if ($notification->read_at === null) {
            $notification->markAsRead();
        }

        return $notification->fresh();
    }

    public function markAllRead(User $user): int
    {
        return $user->unreadNotifications()->update(['read_at' => now()]);
    }
}
