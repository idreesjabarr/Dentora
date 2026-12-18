<?php

namespace App\Http\Requests\Quiz;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateQuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'question' => ['sometimes', 'required', 'string', 'max:2000'],
            'type' => ['sometimes', 'string', Rule::in(['single', 'multiple'])],
            'explanation' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'points' => ['sometimes', 'integer', 'between:1,100'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'options' => ['sometimes', 'array', 'min:2', 'max:10'],
            'options.*.id' => ['nullable', 'integer'],
            'options.*.option_text' => ['required', 'string', 'max:500'],
            'options.*.is_correct' => ['sometimes', 'boolean'],
            'options.*.position' => ['nullable', 'integer', 'min:0', 'max:1000'],
        ];
    }
}
