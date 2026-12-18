<?php

namespace App\Http\Requests\Quiz;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreQuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'question' => ['required', 'string', 'max:2000'],
            'type' => ['required', 'string', Rule::in(['single', 'multiple'])],
            'explanation' => ['nullable', 'string', 'max:2000'],
            'points' => ['nullable', 'integer', 'between:1,100'],
            'position' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'options' => ['required', 'array', 'min:2', 'max:10'],
            'options.*.option_text' => ['required', 'string', 'max:500'],
            'options.*.is_correct' => ['sometimes', 'boolean'],
            'options.*.position' => ['nullable', 'integer', 'min:0', 'max:1000'],
        ];
    }
}
