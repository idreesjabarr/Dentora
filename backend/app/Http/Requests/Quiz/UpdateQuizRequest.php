<?php

namespace App\Http\Requests\Quiz;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateQuizRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'required', 'string', 'min:3', 'max:160'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'category_id' => ['sometimes', 'nullable', 'integer', Rule::exists('quiz_categories', 'id')],
            'time_limit_minutes' => ['sometimes', 'nullable', 'integer', 'between:1,180'],
            'pass_score' => ['sometimes', 'integer', 'between:0,100'],
            'max_attempts' => ['sometimes', 'nullable', 'integer', 'between:1,20'],
            'shuffle_questions' => ['sometimes', 'boolean'],
            'available_from' => ['sometimes', 'nullable', 'date'],
            'available_until' => ['sometimes', 'nullable', 'date'],
        ];
    }
}
