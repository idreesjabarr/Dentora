<?php

namespace App\Services\Ai;

class AiManager
{
    public function provider(): AiProvider
    {
        $name = (string) config('ai.provider', 'none');
        $timeout = (int) config('ai.timeout', 90);

        return match ($name) {
            'anthropic' => $this->hasKey('anthropic')
                ? new AnthropicProvider(config('ai.providers.anthropic'), $timeout)
                : new NullProvider,
            'openai' => $this->hasKey('openai')
                ? new OpenAiCompatibleProvider(config('ai.providers.openai'), $timeout)
                : new NullProvider,
            // The fake provider is for tests and offline demos only; it is ignored in production.
            'fake' => app()->environment('production') ? new NullProvider : new FakeProvider,
            default => new NullProvider,
        };
    }

    public function isConfigured(): bool
    {
        return ! ($this->provider() instanceof NullProvider);
    }

    /** The model an administrator selected, if any (otherwise the provider default is used). */
    public function modelOverride(): ?string
    {
        $model = AiSettings::get('model');

        return is_string($model) && $model !== '' ? $model : null;
    }

    public function effectiveModel(): string
    {
        return $this->modelOverride() ?? $this->provider()->model();
    }

    private function hasKey(string $provider): bool
    {
        return filled(config("ai.providers.$provider.api_key"));
    }
}
