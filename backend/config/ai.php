<?php

/*
| DENTORA Phase 04 — AI Dental Learning Assistant.
|
| Provider credentials are read ONLY from the environment and are never sent to the
| browser. With AI_PROVIDER=none (the default) the assistant UI explains that AI is
| not configured yet and nothing is sent to any third party.
*/
return [
    'enabled' => (bool) env('AI_ENABLED', true),

    // none | anthropic | openai (any OpenAI-compatible endpoint) | fake (tests / local demo only)
    'provider' => env('AI_PROVIDER', 'none'),

    'providers' => [
        'anthropic' => [
            'api_key' => env('ANTHROPIC_API_KEY'),
            'model' => env('AI_MODEL', 'claude-sonnet-5-5'),
            'base_url' => env('ANTHROPIC_BASE_URL', 'https://api.anthropic.com'),
            'version' => '2023-06-01',
        ],
        'openai' => [
            'api_key' => env('OPENAI_API_KEY'),
            'model' => env('AI_MODEL', 'gpt-4o-mini'),
            'base_url' => env('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
        ],
    ],

    'timeout' => (int) env('AI_TIMEOUT', 90),

    'limits' => [
        'per_minute' => (int) env('AI_LIMIT_PER_MINUTE', 8),
        'study_per_minute' => (int) env('AI_LIMIT_STUDY_PER_MINUTE', 5),
        'daily_messages' => (int) env('AI_LIMIT_DAILY_MESSAGES', 60),
        'daily_tokens' => (int) env('AI_LIMIT_DAILY_TOKENS', 150000),
        'max_input_chars' => 4000,
        'max_study_input_chars' => 12000,
        'max_history_messages' => 16,
        'max_output_tokens' => (int) env('AI_MAX_OUTPUT_TOKENS', 1600),
        'max_conversations' => 200,
    ],

    'knowledge' => [
        'enabled' => true,
        'max_chunks' => 5,
        'chunk_size' => 1100,
        'chunk_overlap' => 150,
        'max_document_chars' => 400000,
        'max_upload_kb' => 4096,
        'excerpt_chars' => 260,
    ],

    'languages' => ['ku', 'ar', 'en'],
    'default_language' => 'ku',
];
