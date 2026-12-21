<?php

namespace App\Http\Controllers\Api\V1\Ai;

use App\Http\Controllers\Controller;
use App\Services\Ai\AiManager;
use App\Services\Ai\AiSettings;
use App\Services\Ai\AiUsageService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StatusController extends Controller
{
    public function __invoke(Request $request, AiManager $manager, AiUsageService $usage): JsonResponse
    {
        $settings = AiSettings::all();

        return ApiResponse::success([
            'enabled' => (bool) $settings['enabled'],
            'configured' => $manager->isConfigured(),
            'available' => (bool) $settings['enabled'] && $manager->isConfigured(),
            'study_enabled' => (bool) $settings['study_enabled'],
            'knowledge_enabled' => (bool) $settings['knowledge_enabled'],
            'max_input_chars' => (int) config('ai.limits.max_input_chars'),
            'max_study_input_chars' => (int) config('ai.limits.max_study_input_chars'),
            'languages' => config('ai.languages'),
            'quota' => $usage->quota($request->user()),
        ]);
    }
}
