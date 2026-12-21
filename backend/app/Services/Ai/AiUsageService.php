<?php

namespace App\Services\Ai;

use App\Models\AiUsageLog;
use App\Models\User;

/** Usage tracking and per-user daily limits. */
class AiUsageService
{
    public function record(?User $user, string $feature, ?AiProvider $provider, ?AiResult $result, string $status, ?string $errorCode = null, int $latencyMs = 0): AiUsageLog
    {
        return AiUsageLog::create([
            'user_id' => $user?->id,
            'feature' => $feature,
            'provider' => $provider?->name(),
            'model' => $result?->model ?: $provider?->model(),
            'input_tokens' => $result?->inputTokens ?? 0,
            'output_tokens' => $result?->outputTokens ?? 0,
            'status' => $status,
            'error_code' => $errorCode,
            'latency_ms' => $latencyMs,
        ]);
    }

    /** @return array{messages: int, tokens: int} */
    public function usedToday(User $user): array
    {
        $base = AiUsageLog::query()
            ->where('user_id', $user->id)
            ->whereIn('status', ['ok', 'stopped'])
            ->whereIn('feature', $this->countedFeatures())
            ->where('created_at', '>=', now()->startOfDay());

        return [
            'messages' => (clone $base)->count(),
            'tokens' => (int) (clone $base)->selectRaw('coalesce(sum(input_tokens + output_tokens), 0) as total')->value('total'),
        ];
    }

    public function isExempt(User $user): bool
    {
        return $user->hasPermission('ai.manage');
    }

    /** @return array<string, mixed> */
    public function quota(User $user): array
    {
        $used = $this->usedToday($user);
        $settings = AiSettings::all();
        $exempt = $this->isExempt($user);

        return [
            'unlimited' => $exempt,
            'messages_used' => $used['messages'],
            'messages_limit' => $settings['daily_messages'],
            'messages_remaining' => $exempt ? null : max(0, $settings['daily_messages'] - $used['messages']),
            'tokens_used' => $used['tokens'],
            'tokens_limit' => $settings['daily_tokens'],
        ];
    }

    /** @throws AiException */
    public function assertWithinLimits(User $user): void
    {
        if ($this->isExempt($user)) {
            return;
        }

        $used = $this->usedToday($user);
        $settings = AiSettings::all();

        if ($used['messages'] >= $settings['daily_messages'] || $used['tokens'] >= $settings['daily_tokens']) {
            throw new AiException('AI_DAILY_LIMIT', 'You have reached your daily AI usage limit. It resets tomorrow.', 429, [
                'messages_limit' => $settings['daily_messages'],
            ]);
        }
    }

    /** @return array<int, string> */
    private function countedFeatures(): array
    {
        return ['chat', 'study_summary', 'study_quiz', 'study_flashcards', 'study_plan', 'study_explain', 'study_translate'];
    }
}
