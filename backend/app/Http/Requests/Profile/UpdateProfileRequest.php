<?php

namespace App\Http\Requests\Profile;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('username'))) {
            $this->merge(['username' => strtolower(trim($this->input('username')))]);
        }
    }

    public function rules(): array
    {
        $accountType = $this->user()->account_type;
        $userId = $this->user()->id;

        $rules = [
            'full_name' => ['required', 'string', 'min:2', 'max:120'],
            'username' => [
                'nullable', 'string', 'min:3', 'max:30', 'regex:/^[a-z0-9][a-z0-9._-]*$/',
                Rule::unique('user_profiles', 'username')->ignore($userId, 'user_id'),
            ],
            'bio' => ['nullable', 'string', 'max:500'],
            'professional_title' => ['nullable', 'string', 'max:120'],
            'university' => ['nullable', 'string', 'max:150'],
            'academic_year' => ['nullable', 'integer', 'between:1,7'],
            'graduation_year' => ['nullable', 'integer', 'between:1950,'.((int) date('Y') + 1)],
            'specialisation' => ['nullable', 'string', 'max:120'],
            'qualifications' => ['nullable', 'string', 'max:1000'],
            'country' => ['required', 'string', 'max:80'],
            'city' => ['required', 'string', 'max:80'],
            'contact_email' => ['nullable', 'email:rfc', 'max:120'],
            'contact_phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+()\-\s]{6,30}$/'],
            'show_contact_email' => ['sometimes', 'boolean'],
            'show_contact_phone' => ['sometimes', 'boolean'],
        ];

        if ($accountType === 'student') {
            $rules['university'][] = 'required';
            $rules['academic_year'][] = 'required';
        }

        if (in_array($accountType, ['dentist', 'specialist'], true)) {
            $rules['university'][] = 'required';
            $rules['specialisation'][] = 'required';
            $rules['qualifications'][] = 'required';
            $rules['academic_year'] = ['prohibited'];
        }

        if ($accountType === 'instructor') {
            $rules['specialisation'][] = 'required';
            $rules['academic_year'] = ['prohibited'];
        }

        return $rules;
    }

    public function messages(): array
    {
        return [
            'username.regex' => 'Usernames may contain lowercase letters, numbers, dots, underscores and hyphens.',
        ];
    }
}
