<?php

namespace App\Http\Requests\Clinical;

use Illuminate\Foundation\Http\FormRequest;

class StepRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'title' => [$this->isMethod('post') ? 'required' : 'sometimes', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:30000'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'step_ids' => ['sometimes', 'array', 'max:100'],
            'step_ids.*' => ['integer'],
        ];
    }
}
