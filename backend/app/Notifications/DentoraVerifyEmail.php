<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Facades\URL;

class DentoraVerifyEmail extends VerifyEmail
{
    use Queueable;

    protected function verificationUrl($notifiable): string
    {
        $signedApiUrl = URL::temporarySignedRoute(
            'api.auth.verify-email',
            now()->addHours(24),
            ['id' => $notifiable->getKey(), 'hash' => sha1($notifiable->getEmailForVerification())]
        );

        $query = parse_url($signedApiUrl, PHP_URL_QUERY) ?: '';
        $frontend = rtrim((string) config('app.frontend_url', 'http://localhost:3000'), '/');

        return $frontend.'/verify-email?'.http_build_query([
            'id' => $notifiable->getKey(),
            'hash' => sha1($notifiable->getEmailForVerification()),
        ]).'&'.$query;
    }

    public function toMail($notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Verify your DENTORA email address')
            ->greeting('Welcome to DENTORA')
            ->line('Confirm your email address to activate your account and secure your profile.')
            ->action('Verify email', $this->verificationUrl($notifiable))
            ->line('This link expires in 24 hours. If you did not create a DENTORA account, you can ignore this email.');
    }
}
