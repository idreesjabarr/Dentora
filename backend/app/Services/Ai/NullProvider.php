<?php

namespace App\Services\Ai;

/** Used when no provider is configured: every call explains that AI is not set up yet. */
class NullProvider implements AiProvider
{
    public function name(): string
    {
        return 'none';
    }

    public function model(): string
    {
        return '';
    }

    public function complete(AiRequest $request): AiResult
    {
        throw $this->notConfigured();
    }

    public function stream(AiRequest $request, callable $onDelta): AiResult
    {
        throw $this->notConfigured();
    }

    private function notConfigured(): AiException
    {
        return new AiException('AI_NOT_CONFIGURED', 'The AI assistant has not been configured yet.', 503);
    }
}
