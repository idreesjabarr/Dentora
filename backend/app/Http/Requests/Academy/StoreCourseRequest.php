<?php

namespace App\Http\Requests\Academy;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCourseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'min:3', 'max:160'],
            'summary' => ['nullable', 'string', 'max:300'],
            'description' => ['nullable', 'string', 'max:10000'],
            'category_id' => ['nullable', 'integer', Rule::exists('course_categories', 'id')],
            'level' => ['nullable', 'string', Rule::in(['beginner', 'intermediate', 'advanced'])],
            'instructor_id' => ['nullable', 'integer', Rule::exists('users', 'id')],
        ];
    }
}
