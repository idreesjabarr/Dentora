<?php

return [
    // Default section keys a case must contain before it may be submitted.
    // A specialty may override this with its own required_sections list.
    'default_required_sections' => ['overview', 'diagnostics', 'learning_points'],

    // Student accounts may author cases when an administrator enables it
    // (admin settings endpoint overrides this default at runtime).
    'allow_student_authoring' => (bool) env('CASE_STUDENT_AUTHORING', false),

    'max_images_per_case' => 40,
    'max_image_kb' => 8192,
    'thumbnail_max_dimension' => 900,
    'max_image_dimension' => 8000,

    'difficulties' => ['beginner', 'intermediate', 'advanced'],
    'languages' => ['ku', 'ar', 'en'],

    'media_types' => [
        'intraoral_photo', 'extraoral_photo', 'periapical_radiograph', 'panoramic_radiograph',
        'bitewing', 'cbct', 'dental_model', 'procedure_photo', 'illustration', 'diagram',
    ],

    'comment_max_length' => 2000,

    // A view by the same user (or IP hash for guests) is counted once per window.
    'view_dedup_hours' => 6,
];
