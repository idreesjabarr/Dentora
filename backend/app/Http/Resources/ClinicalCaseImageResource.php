<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ClinicalCaseImageResource extends JsonResource
{
    private ?int $caseIdForUrl = null;

    private ?int $stepIdForContext = null;

    public function forCase(int $caseId, ?int $stepId = null): self
    {
        $this->caseIdForUrl = $caseId;
        $this->stepIdForContext = $stepId;

        return $this;
    }

    public function toArray(Request $request): array
    {
        $caseId = $this->caseIdForUrl ?? $this->clinical_case_id;
        $stepId = $this->stepIdForContext ?? $this->step_id;

        return [
            'id' => $this->id,
            'caseId' => $caseId,
            'stepId' => $stepId,
            'mediaType' => $this->media_type,
            'caption' => $this->caption,
            'description' => $this->description,
            'stage' => $this->stage,
            'position' => (int) $this->position,
            'width' => $this->width,
            'height' => $this->height,
            'status' => $this->status,
            'fileUrl' => '/api/v1/cases/'.$caseId.'/images/'.$this->id.'/file',
            'thumbnailUrl' => '/api/v1/cases/'.$caseId.'/images/'.$this->id.'/thumbnail',
            'removedAt' => $this->removed_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'case' => $this->whenLoaded('clinicalCase', fn () => $this->clinicalCase ? [
                'id' => $this->clinicalCase->id,
                'title' => $this->clinicalCase->titleFor(),
                'status' => $this->clinicalCase->status,
                'author' => $this->clinicalCase->author ? ['id' => $this->clinicalCase->author->id, 'name' => $this->clinicalCase->author->name] : null,
            ] : null),
        ];
    }
}
