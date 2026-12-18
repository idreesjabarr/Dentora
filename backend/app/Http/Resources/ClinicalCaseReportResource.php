<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ClinicalCaseReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'reason' => $this->reason,
            'details' => $this->details,
            'status' => $this->status,
            'resolutionNote' => $this->resolution_note,
            'reviewedAt' => $this->reviewed_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'reporter' => $this->reporter ? ['id' => $this->reporter->id, 'name' => $this->reporter->name, 'email' => $this->reporter->email] : null,
            'reviewer' => $this->reviewer ? ['id' => $this->reviewer->id, 'name' => $this->reviewer->name] : null,
            'clinicalCase' => $this->clinicalCase ? [
                'id' => $this->clinicalCase->id,
                'title' => $this->clinicalCase->titleFor(),
                'status' => $this->clinicalCase->status,
            ] : null,
            'comment' => $this->comment ? [
                'id' => $this->comment->id,
                'body' => mb_substr($this->comment->body, 0, 500),
                'status' => $this->comment->status,
                'author' => $this->comment->author ? ['id' => $this->comment->author->id, 'name' => $this->comment->author->name] : null,
            ] : null,
        ];
    }
}
