<?php

namespace App\Http\Requests\Community;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePostRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'body' => ['sometimes', 'required', 'string', 'max:3000'],
            'category_id' => ['sometimes', 'nullable', 'integer', Rule::exists('community_categories', 'id')],
        ];
    }
}
