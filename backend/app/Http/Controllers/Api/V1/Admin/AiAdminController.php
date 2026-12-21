<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AiDocument;
use App\Models\AiUsageLog;
use App\Services\Ai\AiException;
use App\Services\Ai\AiManager;
use App\Services\Ai\AiRequest;
use App\Services\Ai\AiSettings;
use App\Services\Ai\AiUsageService;
use App\Services\AuditService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AiAdminController extends Controller
{
    public function __construct(
        private readonly AiManager $manager,
        private readonly AuditService $audit,
    ) {}

    public function settings(): JsonResponse
    {
        return ApiResponse::success($this->settingsPayload());
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $data = $request->validate([
            'enabled' => ['sometimes', 'boolean'],
            'knowledge_enabled' => ['sometimes', 'boolean'],
            'study_enabled' => ['sometimes', 'boolean'],
            'daily_messages' => ['sometimes', 'integer', 'between:1,1000'],
            'daily_tokens' => ['sometimes', 'integer', 'between:1000,5000000'],
            'per_minute' => ['sometimes', 'integer', 'between:1,60'],
            'model' => ['sometimes', 'nullable', 'string', 'max:80', 'regex:/^[A-Za-z0-9._:\/-]+$/'],
        ]);

        if (array_key_exists('model', $data) && ($data['model'] === null || trim($data['model']) === '')) {
            $data['model'] = null;
        }

        AiSettings::update($data);
        $this->audit->log('ai.settings.updated', null, 'AI assistant settings changed', ['changed' => array_keys($data)]);

        return ApiResponse::success($this->settingsPayload(), 'AI settings saved.');
    }

    /** Make one tiny request to verify the configured provider and key. */
    public function test(Request $request, AiUsageService $usage): JsonResponse
    {
        $provider = $this->manager->provider();
        $started = microtime(true);

        try {
            $result = $provider->complete(new AiRequest('Reply with the single word OK.', [['role' => 'user', 'content' => 'ping']], 16, 0.0, $this->manager->modelOverride()));
        } catch (AiException $e) {
            $usage->record($request->user(), 'admin_test', $provider, null, 'error', $e->errorCode, (int) round((microtime(true) - $started) * 1000));

            throw $e;
        }

        $latency = (int) round((microtime(true) - $started) * 1000);
        $usage->record($request->user(), 'admin_test', $provider, $result, 'ok', null, $latency);

        return ApiResponse::success(['ok' => true, 'provider' => $provider->name(), 'model' => $result->model, 'latency_ms' => $latency]);
    }

    public function usage(Request $request): JsonResponse
    {
        $days = max(1, min(90, (int) $request->query('days', 14)));
        $since = now()->subDays($days - 1)->startOfDay();
        $base = fn () => AiUsageLog::query()->where('created_at', '>=', $since);

        $totals = $base()->selectRaw(
            "count(*) filter (where status in ('ok','stopped') and feature = 'chat') as chat_requests,
             count(*) filter (where status in ('ok','stopped') and feature like 'study_%') as study_requests,
             count(*) filter (where status = 'error') as errors,
             coalesce(sum(input_tokens), 0) as input_tokens,
             coalesce(sum(output_tokens), 0) as output_tokens,
             count(distinct user_id) as active_users,
             coalesce(avg(latency_ms) filter (where status = 'ok'), 0) as avg_latency_ms"
        )->first();

        $daily = $base()->selectRaw("to_char(created_at, 'YYYY-MM-DD') as day, count(*) as requests, coalesce(sum(input_tokens + output_tokens), 0) as tokens")
            ->groupBy('day')->orderBy('day')->get()
            ->map(fn ($r) => ['date' => $r->day, 'requests' => (int) $r->requests, 'tokens' => (int) $r->tokens]);

        $errors = $base()->where('status', 'error')->selectRaw('error_code, count(*) as total')->groupBy('error_code')->orderByDesc('total')->limit(8)->get()
            ->map(fn ($r) => ['code' => $r->error_code, 'count' => (int) $r->total]);

        $top = $base()->whereNotNull('user_id')->selectRaw('user_id, count(*) as requests, coalesce(sum(input_tokens + output_tokens), 0) as tokens')
            ->groupBy('user_id')->orderByDesc('requests')->limit(10)->get();
        $names = DB::table('users')->whereIn('id', $top->pluck('user_id'))->pluck('name', 'id');

        return ApiResponse::success([
            'days' => $days,
            'totals' => [
                'chat_requests' => (int) $totals->chat_requests,
                'study_requests' => (int) $totals->study_requests,
                'errors' => (int) $totals->errors,
                'input_tokens' => (int) $totals->input_tokens,
                'output_tokens' => (int) $totals->output_tokens,
                'active_users' => (int) $totals->active_users,
                'avg_latency_ms' => (int) round((float) $totals->avg_latency_ms),
            ],
            'daily' => $daily,
            'errors' => $errors,
            'top_users' => $top->map(fn ($r) => ['user_id' => (int) $r->user_id, 'name' => $names[$r->user_id] ?? '—', 'requests' => (int) $r->requests, 'tokens' => (int) $r->tokens]),
            'documents' => ['total' => AiDocument::count(), 'ready' => AiDocument::where('status', 'ready')->count()],
        ]);
    }

    private function settingsPayload(): array
    {
        $provider = $this->manager->provider();

        return [
            'settings' => AiSettings::all(),
            'provider' => [
                'name' => (string) config('ai.provider'),
                'configured' => $this->manager->isConfigured(),
                'default_model' => $provider->model(),
                'effective_model' => $this->manager->effectiveModel(),
            ],
        ];
    }
}
