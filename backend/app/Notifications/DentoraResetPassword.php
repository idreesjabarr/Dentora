<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Notifications\Messages\MailMessage;

class DentoraResetPassword extends ResetPassword
{
    protected function resetUrl($notifiable): string
    {
        $frontend = rtrim((string) config('app.frontend_url', 'http://localhost:3000'), '/');

        return $frontend.'/reset-password?'.http_build_query([
            'token' => $this->token,
            'email' => $notifiable->getEmailForPasswordReset(),
        ]);
    }

    public function toMail($notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Reset your DENTORA password')
            ->greeting('Password reset request')
            ->line('We received a request to reset the password for your DENTORA account.')
            ->action('Reset password', $this->resetUrl($notifiable))
            ->line('This link expires in 60 minutes. If you did not request a reset, no action is needed.');
    }
}
