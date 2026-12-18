<?php

namespace App\Http\Resources;

use App\Models\ClinicalCaseImage;
use App\Models\ClinicalCaseStep;
use App\Support\HtmlSanitizer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class ClinicalCaseDetailResource extends ClinicalCaseResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $base = parent::toArray($request);

        $images = $this->relationLoaded('images')
            ? $this->images
            : ($this->relationLoaded('activeImages') ? $this->activeImages : collect());

        $isOwner = $user && (int) $this->author_id === (int) $user->id;
        $canReview = $user && (int) $this->author_id !== (int) $user->id
            && (Gate::forUser($user)->allows('review', $this->resource));

        return array_merge($base, [
            'keywords' => $this->keywords,
            'overview' => HtmlSanitizer::clean($this->overview),
            'chiefComplaint' => HtmlSanitizer::clean($this->chief_complaint),
            'history' => HtmlSanitizer::clean($this->history),
            'examination' => $this->sanitizeRichMap($this->examination),
            'diagnostics' => $this->diagnosticsPayload(),
            'treatmentPlanning' => $this->sanitizeRichMap($this->treatment_planning),
            'outcome' => $this->sanitizeRichMap($this->outcome),
            'discussion' => HtmlSanitizer::clean($this->discussion),
            'learningPoints' => collect($this->learning_points ?? [])->map(fn ($p) => HtmlSanitizer::plain(is_string($p) ? $p : '', 1000))->filter()->values()->all(),
            'references' => collect($this->references ?? [])->map(fn ($ref) => [
                'label' => $ref['label'] ?? null,
                'citation' => $ref['citation'] ?? null,
                'url' => $ref['url'] ?? null,
            ])->values()->all(),
            'consentConfirmed' => (bool) $this->consent_confirmed,
            'consentConfirmedAt' => $this->consent_confirmed_at?->toISOString(),
            'presentSections' => $this->presentSections(),
            'steps' => $this->relationLoaded('steps')
                ? $this->steps->map(fn (ClinicalCaseStep $step) => [
                    'id' => $step->id,
                    'title' => $step->title,
                    'description' => HtmlSanitizer::clean($step->description),
                    'position' => $step->position,
                    'imageIds' => $images->where('step_id', $step->id)->pluck('id')->values()->all(),
                ])->values()->all()
                : [],
            'images' => $images->map(fn (ClinicalCaseImage $image) => (new ClinicalCaseImageResource($image))->forCase($this->id, $image->step_id)->resolve($request))->values()->all(),
            'permissions' => [
                'canEdit' => (bool) ($user && Gate::forUser($user)->allows('update', $this->resource)),
                'canDelete' => (bool) ($user && Gate::forUser($user)->allows('delete', $this->resource)),
                'canSubmit' => (bool) ($user && Gate::forUser($user)->allows('submit', $this->resource)),
                'canArchive' => (bool) ($user && Gate::forUser($user)->allows('archive', $this->resource)),
                'canManageMedia' => (bool) ($user && Gate::forUser($user)->allows('manageMedia', $this->resource)),
                'canReview' => (bool) $canReview,
                'canPublish' => (bool) ($user && Gate::forUser($user)->allows('publish', $this->resource)),
                'isOwner' => (bool) $isOwner,
            ],
        ]);
    }

    private function sanitizeRichMap(mixed $value): array
    {
        $value = is_array($value) ? $value : [];
        $out = [];
        foreach ($value as $key => $field) {
            if ($key === 'differential') {
                continue;
            }
            $out[$key] = is_string($field) ? HtmlSanitizer::clean($field) : '';
        }

        return $out;
    }

    private function diagnosticsPayload(): array
    {
        $value = is_array($this->diagnostics) ? $this->diagnostics : [];

        return [
            'clinical_findings' => HtmlSanitizer::clean($value['clinical_findings'] ?? ''),
            'radiographic_findings' => HtmlSanitizer::clean($value['radiographic_findings'] ?? ''),
            'observations' => HtmlSanitizer::clean($value['observations'] ?? ''),
            'final_diagnosis' => HtmlSanitizer::clean($value['final_diagnosis'] ?? ''),
            'differential' => collect($value['differential'] ?? [])
                ->map(fn ($item) => HtmlSanitizer::plain(is_string($item) ? $item : '', 300))
                ->filter()->values()->all(),
        ];
    }
}
