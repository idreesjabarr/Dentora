<?php

namespace App\Http\Requests\Clinical;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCaseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'language' => ['sometimes', 'string', Rule::in(['ku', 'ar', 'en'])],
            'title_ku' => ['nullable', 'string', 'max:220'],
            'title_ar' => ['nullable', 'string', 'max:220'],
            'title_en' => ['nullable', 'string', 'max:220'],
            'summary_ku' => ['nullable', 'string', 'max:2000'],
            'summary_ar' => ['nullable', 'string', 'max:2000'],
            'summary_en' => ['nullable', 'string', 'max:2000'],
            'specialty_id' => ['nullable', 'integer', Rule::exists('clinical_specialties', 'id')],
            'category_id' => ['nullable', 'integer', Rule::exists('clinical_categories', 'id')],
            'difficulty' => ['sometimes', 'string', Rule::in(['beginner', 'intermediate', 'advanced'])],
            'diagnosis' => ['nullable', 'string', 'max:255'],
            'keywords' => ['nullable', 'string', 'max:500'],
            'tag_ids' => ['nullable', 'array', 'max:15'],
            'tag_ids.*' => ['integer', Rule::exists('clinical_tags', 'id')],
            'overview' => ['nullable', 'string', 'max:60000'],
            'chief_complaint' => ['nullable', 'string', 'max:20000'],
            'history' => ['nullable', 'string', 'max:30000'],
            'examination' => ['nullable', 'array'],
            'examination.extraoral' => ['nullable', 'string', 'max:20000'],
            'examination.intraoral' => ['nullable', 'string', 'max:20000'],
            'examination.soft_tissue' => ['nullable', 'string', 'max:20000'],
            'examination.hard_tissue' => ['nullable', 'string', 'max:20000'],
            'examination.periodontal' => ['nullable', 'string', 'max:20000'],
            'examination.occlusal' => ['nullable', 'string', 'max:20000'],
            'diagnostics' => ['nullable', 'array'],
            'diagnostics.clinical_findings' => ['nullable', 'string', 'max:20000'],
            'diagnostics.radiographic_findings' => ['nullable', 'string', 'max:20000'],
            'diagnostics.observations' => ['nullable', 'string', 'max:20000'],
            'diagnostics.differential' => ['nullable', 'array', 'max:20'],
            'diagnostics.differential.*' => ['string', 'max:300'],
            'diagnostics.final_diagnosis' => ['nullable', 'string', 'max:500'],
            'treatment_planning' => ['nullable', 'array'],
            'treatment_planning.objectives' => ['nullable', 'string', 'max:20000'],
            'treatment_planning.options' => ['nullable', 'string', 'max:20000'],
            'treatment_planning.rationale' => ['nullable', 'string', 'max:20000'],
            'treatment_planning.considerations' => ['nullable', 'string', 'max:20000'],
            'treatment_planning.limitations' => ['nullable', 'string', 'max:20000'],
            'outcome' => ['nullable', 'array'],
            'outcome.immediate' => ['nullable', 'string', 'max:20000'],
            'outcome.followup' => ['nullable', 'string', 'max:20000'],
            'outcome.observations' => ['nullable', 'string', 'max:20000'],
            'outcome.complications' => ['nullable', 'string', 'max:20000'],
            'discussion' => ['nullable', 'string', 'max:60000'],
            'learning_points' => ['nullable', 'array', 'max:20'],
            'learning_points.*' => ['string', 'max:1000'],
            'references' => ['nullable', 'array', 'max:50'],
            'references.*.label' => ['nullable', 'string', 'max:200'],
            'references.*.citation' => ['nullable', 'string', 'max:1000'],
            'references.*.url' => ['nullable', 'string', 'max:600'],
            'consent_confirmed' => ['sometimes', 'boolean'],
            'is_featured' => ['sometimes', 'boolean'],
        ];
    }
}
