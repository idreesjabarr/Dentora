<?php

namespace App\Http\Requests\Clinical;

class ClinicalRules
{
    public const MEDIA_TYPES = [
        'intraoral_photo', 'extraoral_photo', 'periapical_radiograph', 'panoramic_radiograph',
        'bitewing', 'cbct', 'dental_model', 'procedure_photo', 'illustration', 'diagram',
    ];

    public const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];

    public const LANGUAGES = ['ku', 'ar', 'en'];
}
