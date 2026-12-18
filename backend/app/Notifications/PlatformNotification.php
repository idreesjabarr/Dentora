<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;

class PlatformNotification extends Notification
{
    public function __construct(
        private readonly string $kind,
        private readonly string $title,
        private readonly string $body,
        private readonly ?string $url = null,
        private readonly array $params = [],
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        return [
            'kind' => $this->kind,
            'title' => $this->title,
            'body' => $this->body,
            'url' => $this->url,
            'params' => $this->params,
        ];
    }

    public function toArray(object $notifiable): array
    {
        return $this->toDatabase($notifiable);
    }
}
