<?php

namespace App\Http\Requests\Clinical;

use Illuminate\Foundation\Http\FormRequest;

class SettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'allow_student_authoring' => ['sometimes', 'boolean'],
            'default_required_sections' => ['sometimes', 'array', 'max:20'],
            'default_required_sections.*' => ['string', 'in:overview,chief_complaint,history,examination,diagnostics,treatment_planning,procedure,outcome,discussion,references,learning_points'],
        ];
    }
}
