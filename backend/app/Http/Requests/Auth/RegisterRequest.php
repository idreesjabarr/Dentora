<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $accountType = $this->input('account_type');

        $rules = [
            'full_name' => ['required', 'string', 'min:2', 'max:120'],
            'email' => ['required', 'string', 'email:rfc', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', 'confirmed', Password::min(12)->mixedCase()->numbers()->symbols()->uncompromised()],
            'account_type' => ['required', 'string', Rule::in(['student', 'dentist', 'specialist', 'instructor'])],
            'university' => ['nullable', 'string', 'max:150'],
            'academic_year' => ['nullable', 'integer', 'between:1,7'],
            'specialisation' => ['nullable', 'string', 'max:120'],
            'qualifications' => ['nullable', 'string', 'max:1000'],
            'country' => ['required', 'string', 'max:80'],
            'city' => ['required', 'string', 'max:80'],
            'locale' => ['sometimes', 'string', Rule::in(['ku', 'ar', 'en'])],
            'remember' => ['sometimes', 'boolean'],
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
            'email.unique' => 'An account with this email address already exists.',
        ];
    }
}
