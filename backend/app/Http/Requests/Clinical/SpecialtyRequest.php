<?php

namespace App\Http\Requests\Clinical;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SpecialtyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        $required = $this->isMethod('post') ? 'required' : 'sometimes';

        return [
            'name_en' => [$required, 'string', 'max:140'],
            'name_ku' => ['nullable', 'string', 'max:140'],
            'name_ar' => ['nullable', 'string', 'max:140'],
            'description_ku' => ['nullable', 'string', 'max:2000'],
            'description_ar' => ['nullable', 'string', 'max:2000'],
            'description_en' => ['nullable', 'string', 'max:2000'],
            'slug' => ['nullable', 'string', 'max:80', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:100000'],
            'is_active' => ['sometimes', 'boolean'],
            'required_sections' => ['nullable', 'array', 'max:20'],
            'required_sections.*' => ['string', Rule::in(['overview', 'chief_complaint', 'history', 'examination', 'diagnostics', 'treatment_planning', 'procedure', 'outcome', 'discussion', 'references', 'learning_points'])],
        ];
    }
}
