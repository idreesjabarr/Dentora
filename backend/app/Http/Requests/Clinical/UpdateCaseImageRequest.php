<?php

namespace App\Http\Requests\Clinical;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCaseImageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'media_type' => ['sometimes', 'string', Rule::in(ClinicalRules::MEDIA_TYPES)],
            'caption' => ['nullable', 'string', 'max:400'],
            'description' => ['nullable', 'string', 'max:2000'],
            'stage' => ['nullable', 'string', 'max:80'],
            'step_id' => ['nullable', 'integer'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:1000'],
        ];
    }
}
