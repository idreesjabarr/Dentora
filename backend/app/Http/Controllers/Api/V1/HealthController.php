<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $databaseOk = true;

        try {
            DB::select('select 1');
        } catch (\Throwable) {
            $databaseOk = false;
        }

        // Public health payload: no environment name, paths, credentials or
        // framework details are exposed to anonymous callers.
        $payload = [
            'status' => $databaseOk ? 'ok' : 'degraded',
            'service' => 'dentora-api',
            'version' => config('app.version', '1.0.0-phase02'),
            'database' => $databaseOk ? 'ok' : 'unavailable',
            'timestamp' => now()->toISOString(),
        ];

        return ApiResponse::success($payload, null, $databaseOk ? 200 : 503);
    }
}
