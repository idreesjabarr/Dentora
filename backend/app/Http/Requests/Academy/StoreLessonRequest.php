<?php

namespace App\Http\Requests\Academy;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreLessonRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:160'],
            'content_type' => ['required', 'string', Rule::in(['text', 'image', 'video', 'resource'])],
            'body' => ['nullable', 'string', 'max:50000'],
            'video_url' => ['nullable', 'string', 'max:500', 'url:http,https'],
            'resource_name' => ['nullable', 'string', 'max:150'],
            'duration_minutes' => ['nullable', 'integer', 'between:1,600'],
            'position' => ['nullable', 'integer', 'min:0', 'max:5000'],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
            'resource' => ['nullable', 'file', 'mimes:pdf,doc,docx,ppt,pptx,zip,txt,jpg,jpeg,png,webp', 'max:4096'],
        ];
    }
}
