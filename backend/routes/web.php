<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json([
    'service' => 'dentora-api',
    'version' => config('app.version', '1.0.0-phase01'),
    'health' => '/api/v1/health',
]));
