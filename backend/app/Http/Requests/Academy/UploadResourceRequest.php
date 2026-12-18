<?php

namespace App\Http\Requests\Academy;

use Illuminate\Foundation\Http\FormRequest;

class UploadResourceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'resource' => ['required', 'file', 'mimes:pdf,doc,docx,ppt,pptx,zip,txt,jpg,jpeg,png,webp', 'max:4096'],
        ];
    }
}
