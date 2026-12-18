<?php

namespace App\Http\Requests\Clinical;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCaseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'language' => ['nullable', 'string', Rule::in(['ku', 'ar', 'en'])],
            'title_ku' => ['nullable', 'string', 'max:220'],
            'title_ar' => ['nullable', 'string', 'max:220'],
            'title_en' => ['nullable', 'string', 'max:220'],
            'summary_ku' => ['nullable', 'string', 'max:2000'],
            'summary_ar' => ['nullable', 'string', 'max:2000'],
            'summary_en' => ['nullable', 'string', 'max:2000'],
            'specialty_id' => ['nullable', 'integer', Rule::exists('clinical_specialties', 'id')],
            'category_id' => ['nullable', 'integer', Rule::exists('clinical_categories', 'id')],
            'difficulty' => ['nullable', 'string', Rule::in(['beginner', 'intermediate', 'advanced'])],
            'diagnosis' => ['nullable', 'string', 'max:255'],
            'keywords' => ['nullable', 'string', 'max:500'],
            'tag_ids' => ['nullable', 'array', 'max:15'],
            'tag_ids.*' => ['integer', Rule::exists('clinical_tags', 'id')],
        ];
    }
}
