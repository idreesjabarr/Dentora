<?php

namespace App\Http\Requests\Clinical;

use Illuminate\Foundation\Http\FormRequest;

class ReportCaseContentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'target_type' => ['required', 'string', 'in:case,comment'],
            'target_id' => ['required', 'integer'],
            'reason' => ['required', 'string', 'in:privacy,inappropriate,spam,misleading,copyright,other'],
            'details' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
