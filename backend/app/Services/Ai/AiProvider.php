<?php

namespace App\Services\Ai;

interface AiProvider
{
    public function name(): string;

    public function model(): string;

    /** @throws AiException */
    public function complete(AiRequest $request): AiResult;

    /**
     * Stream the answer. $onDelta receives each text fragment as it arrives and may return
     * false to stop generation early (for example when the client disconnected).
     *
     * @param  callable(string): (bool|void)  $onDelta
     *
     * @throws AiException
     */
    public function stream(AiRequest $request, callable $onDelta): AiResult;
}
