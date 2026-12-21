<?php

namespace App\Services\Ai;

use App\Models\PlatformSetting;

/**
 * Effective AI settings: environment defaults (config/ai.php) overridden by values an
 * administrator saved in the platform settings table. Secrets are never stored here.
 */
class AiSettings
{
    public const KEY = 'ai.settings';

    public static function defaults(): array
    {
        return [
            'enabled' => (bool) config('ai.enabled'),
            'knowledge_enabled' => (bool) config('ai.knowledge.enabled'),
            'study_enabled' => true,
            'daily_messages' => (int) config('ai.limits.daily_messages'),
            'daily_tokens' => (int) config('ai.limits.daily_tokens'),
            'per_minute' => (int) config('ai.limits.per_minute'),
            'model' => null,
        ];
    }

    public static function all(): array
    {
        $stored = PlatformSetting::getValue(self::KEY, []);

        return array_merge(self::defaults(), is_array($stored) ? array_intersect_key($stored, self::defaults()) : []);
    }

    public static function get(string $key): mixed
    {
        return self::all()[$key] ?? null;
    }

    public static function update(array $values): array
    {
        $current = self::all();
        $merged = array_merge($current, array_intersect_key($values, self::defaults()));
        PlatformSetting::setValue(self::KEY, $merged);

        return $merged;
    }
}
