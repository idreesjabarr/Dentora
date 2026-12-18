<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ModerationActionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'action' => $this->action,
            'targetType' => $this->target_type,
            'targetId' => $this->target_id ? (int) $this->target_id : null,
            'reason' => $this->reason,
            'metadata' => $this->metadata,
            'createdAt' => $this->created_at?->toISOString(),
            'moderator' => $this->moderator ? ['id' => $this->moderator->id, 'name' => $this->moderator->name] : null,
            'targetUser' => $this->targetUser ? ['id' => $this->targetUser->id, 'name' => $this->targetUser->name] : null,
        ];
    }
}
