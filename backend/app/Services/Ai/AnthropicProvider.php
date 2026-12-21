<?php

namespace App\Services\Ai;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class AnthropicProvider implements AiProvider
{
    public function __construct(private readonly array $config, private readonly int $timeout) {}

    public function name(): string
    {
        return 'anthropic';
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
        $text = '';

        foreach ($json['content'] ?? [] as $block) {
            if (($block['type'] ?? null) === 'text') {
                $text .= (string) ($block['text'] ?? '');
            }
        }

        if (trim($text) === '') {
            throw new AiException('AI_EMPTY_RESPONSE', 'The AI service returned an empty answer. Please try again.', 502);
        }

        return new AiResult(
            $text,
            (int) ($json['usage']['input_tokens'] ?? 0),
            (int) ($json['usage']['output_tokens'] ?? 0),
            (string) ($json['model'] ?? $this->model()),
            $json['stop_reason'] ?? null,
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
        $model = $this->model();
        $stop = null;
        $halted = false;

        while (! $body->eof() && ! $halted) {
            $buffer .= $body->read(1024);

            while (! $halted && ($pos = strpos($buffer, "\n\n")) !== false) {
                $event = substr($buffer, 0, $pos);
                $buffer = substr($buffer, $pos + 2);
                $data = null;

                foreach (explode("\n", $event) as $line) {
                    if (str_starts_with($line, 'data:')) {
                        $data = json_decode(trim(substr($line, 5)), true);
                    }
                }

                if (! is_array($data)) {
                    continue;
                }

                switch ($data['type'] ?? '') {
                    case 'message_start':
                        $in = (int) ($data['message']['usage']['input_tokens'] ?? $in);
                        $model = (string) ($data['message']['model'] ?? $model);
                        break;
                    case 'content_block_delta':
                        if (($data['delta']['type'] ?? '') === 'text_delta') {
                            $piece = (string) ($data['delta']['text'] ?? '');
                            $text .= $piece;

                            if ($piece !== '' && $onDelta($piece) === false) {
                                $halted = true;
                            }
                        }
                        break;
                    case 'message_delta':
                        $out = (int) ($data['usage']['output_tokens'] ?? $out);
                        $stop = $data['delta']['stop_reason'] ?? $stop;
                        break;
                    case 'error':
                        Log::warning('AI provider stream error', ['provider' => 'anthropic', 'type' => $data['error']['type'] ?? null]);
                        throw new AiException('AI_PROVIDER_ERROR', 'The AI service reported an error. Please try again.', 502);
                }
            }
        }

        $body->close();

        if (trim($text) === '') {
            throw new AiException('AI_EMPTY_RESPONSE', 'The AI service returned an empty answer. Please try again.', 502);
        }

        return new AiResult($text, $in, $out, $model, $stop);
    }

    private function client(): PendingRequest
    {
        return Http::withHeaders([
            'x-api-key' => (string) $this->config['api_key'],
            'anthropic-version' => (string) ($this->config['version'] ?? '2023-06-01'),
        ])->acceptJson()->asJson()->timeout($this->timeout);
    }

    private function url(): string
    {
        return rtrim((string) $this->config['base_url'], '/').'/v1/messages';
    }

    private function payload(AiRequest $request, bool $stream): array
    {
        return [
            'model' => $request->modelOverride ?: $this->model(),
            'max_tokens' => $request->maxTokens,
            'temperature' => $request->temperature,
            'system' => $request->system,
            'messages' => $request->messages,
            'stream' => $stream,
        ];
    }

    private function assertOk(Response $response): void
    {
        if ($response->successful()) {
            return;
        }

        $status = $response->status();
        // Provider error bodies are logged without request content and never returned to the user.
        Log::warning('AI provider request failed', ['provider' => 'anthropic', 'status' => $status]);

        throw match (true) {
            $status === 401, $status === 403 => new AiException('AI_AUTH_ERROR', 'The AI service credentials were rejected. Please contact an administrator.', 502),
            $status === 429 => new AiException('AI_UPSTREAM_BUSY', 'The AI service is busy right now. Please try again in a moment.', 503),
            $status >= 500 => new AiException('AI_UNAVAILABLE', 'The AI service is temporarily unavailable.', 503),
            default => new AiException('AI_PROVIDER_ERROR', 'The AI service could not process this request.', 502),
        };
    }
}
