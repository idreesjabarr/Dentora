<?php

namespace App\Services\Ai;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/** Works with OpenAI and any provider exposing the OpenAI chat-completions format. */
class OpenAiCompatibleProvider implements AiProvider
{
    public function __construct(private readonly array $config, private readonly int $timeout) {}

    public function name(): string
    {
        return 'openai';
    }

    public function model(): string
    {
        return (string) ($this->config['model'] ?? '');
    }

    public function complete(AiRequest $request): AiResult
    {
        try {
            $response = $this->client()->post($this->url(), $this->payload($request, false));
        } catch (ConnectionException $e) {
            throw new AiException('AI_UNAVAILABLE', 'The AI service could not be reached. Please try again.', 503);
        }

        $this->assertOk($response);
        $json = $response->json() ?? [];
        $text = (string) ($json['choices'][0]['message']['content'] ?? '');

        if (trim($text) === '') {
            throw new AiException('AI_EMPTY_RESPONSE', 'The AI service returned an empty answer. Please try again.', 502);
        }

        return new AiResult(
            $text,
            (int) ($json['usage']['prompt_tokens'] ?? 0),
            (int) ($json['usage']['completion_tokens'] ?? 0),
            (string) ($json['model'] ?? $this->model()),
            $json['choices'][0]['finish_reason'] ?? null,
        );
    }

    public function stream(AiRequest $request, callable $onDelta): AiResult
    {
        try {
            $response = $this->client()->withOptions(['stream' => true])->post($this->url(), $this->payload($request, true));
        } catch (ConnectionException $e) {
            throw new AiException('AI_UNAVAILABLE', 'The AI service could not be reached. Please try again.', 503);
        }

        $this->assertOk($response);

        $body = $response->toPsrResponse()->getBody();
        $buffer = '';
        $text = '';
        $in = 0;
        $out = 0;
        $stop = null;
        $halted = false;

        while (! $body->eof() && ! $halted) {
            $buffer .= $body->read(1024);

            while (! $halted && ($pos = strpos($buffer, "\n")) !== false) {
                $line = trim(substr($buffer, 0, $pos));
                $buffer = substr($buffer, $pos + 1);

                if (! str_starts_with($line, 'data:')) {
                    continue;
                }

                $payload = trim(substr($line, 5));

                if ($payload === '' || $payload === '[DONE]') {
                    continue;
                }

                $data = json_decode($payload, true);

                if (! is_array($data)) {
                    continue;
                }

                $piece = (string) ($data['choices'][0]['delta']['content'] ?? '');

                if ($piece !== '') {
                    $text .= $piece;

                    if ($onDelta($piece) === false) {
                        $halted = true;
                    }
                }

                $stop = $data['choices'][0]['finish_reason'] ?? $stop;

                if (isset($data['usage'])) {
                    $in = (int) ($data['usage']['prompt_tokens'] ?? $in);
                    $out = (int) ($data['usage']['completion_tokens'] ?? $out);
                }
            }
        }

        $body->close();

        if (trim($text) === '') {
            throw new AiException('AI_EMPTY_RESPONSE', 'The AI service returned an empty answer. Please try again.', 502);
        }

        return new AiResult($text, $in, $out ?: max(1, intdiv(mb_strlen($text), 4)), $this->model(), $stop);
    }

    private function client(): PendingRequest
    {
        return Http::withToken((string) $this->config['api_key'])->acceptJson()->asJson()->timeout($this->timeout);
    }

    private function url(): string
    {
        return rtrim((string) $this->config['base_url'], '/').'/chat/completions';
    }

    private function payload(AiRequest $request, bool $stream): array
    {
        $payload = [
            'model' => $request->modelOverride ?: $this->model(),
            'max_tokens' => $request->maxTokens,
            'temperature' => $request->temperature,
            'messages' => array_merge([['role' => 'system', 'content' => $request->system]], $request->messages),
            'stream' => $stream,
        ];

        if ($stream) {
            $payload['stream_options'] = ['include_usage' => true];
        }

        return $payload;
    }

    private function assertOk(Response $response): void
    {
        if ($response->successful()) {
            return;
        }

        $status = $response->status();
        Log::warning('AI provider request failed', ['provider' => 'openai', 'status' => $status]);

        throw match (true) {
            $status === 401, $status === 403 => new AiException('AI_AUTH_ERROR', 'The AI service credentials were rejected. Please contact an administrator.', 502),
            $status === 429 => new AiException('AI_UPSTREAM_BUSY', 'The AI service is busy right now. Please try again in a moment.', 503),
            $status >= 500 => new AiException('AI_UNAVAILABLE', 'The AI service is temporarily unavailable.', 503),
            default => new AiException('AI_PROVIDER_ERROR', 'The AI service could not process this request.', 502),
        };
    }
}
