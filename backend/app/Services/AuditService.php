<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\AuthEvent;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class AuditService
{
    public function log(string $action, ?Model $subject = null, ?string $description = null, array $metadata = [], ?int $userId = null): AuditLog
    {
        $request = request();

        return AuditLog::create([
            'user_id' => $userId ?? Auth::id(),
            'action' => $action,
            'auditable_type' => $subject ? $subject::class : null,
            'auditable_id' => $subject ? (string) $subject->getKey() : null,
            'description' => $description,
            'ip_address' => $request instanceof Request ? $request->ip() : null,
            'user_agent' => $request instanceof Request ? substr((string) $request->userAgent(), 0, 1000) : null,
            'metadata' => $metadata ?: null,
            'created_at' => now(),
        ]);
    }

    public function authEvent(string $event, ?int $userId = null, ?string $email = null, array $metadata = []): AuthEvent
    {
        $request = request();

        return AuthEvent::create([
            'user_id' => $userId,
            'email' => $email,
            'event' => $event,
            'ip_address' => $request instanceof Request ? $request->ip() : null,
            'user_agent' => $request instanceof Request ? substr((string) $request->userAgent(), 0, 1000) : null,
            'metadata' => $metadata ?: null,
            'created_at' => now(),
        ]);
    }
}
