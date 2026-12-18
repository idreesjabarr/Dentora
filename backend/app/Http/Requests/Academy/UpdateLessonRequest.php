<?php

namespace App\Http\Requests\Academy;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateLessonRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'required', 'string', 'max:160'],
            'content_type' => ['sometimes', 'string', Rule::in(['text', 'image', 'video', 'resource'])],
            'body' => ['sometimes', 'nullable', 'string', 'max:50000'],
            'video_url' => ['sometimes', 'nullable', 'string', 'max:500', 'url:http,https'],
            'resource_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'duration_minutes' => ['sometimes', 'nullable', 'integer', 'between:1,600'],
            'position' => ['sometimes', 'integer', 'min:0', 'max:5000'],
            'section_id' => ['sometimes', 'integer', Rule::exists('course_sections', 'id')],
        ];
    }
}
