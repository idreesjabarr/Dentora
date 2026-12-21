<?php

namespace Tests\Unit\Ai;

use App\Services\Ai\AiException;
use App\Services\Ai\AiManager;
use App\Services\Ai\AiRequest;
use App\Services\Ai\AnthropicProvider;
use App\Services\Ai\FakeProvider;
use App\Services\Ai\NullProvider;
use App\Services\Ai\OpenAiCompatibleProvider;
use App\Services\Ai\TextTools;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AiUnitTest extends TestCase
{
    public function test_chunking_respects_size_and_keeps_all_text(): void
    {
        $text = implode("\n\n", array_map(fn ($i) => "Paragraph $i ".str_repeat('word ', 60), range(1, 12)));
        $chunks = TextTools::chunk($text, 700, 80);

        $this->assertGreaterThan(3, count($chunks));

        foreach ($chunks as $chunk) {
            $this->assertLessThanOrEqual(1000, mb_strlen($chunk));
        }

        $joined = implode(' ', $chunks);

        foreach (range(1, 12) as $i) {
            $this->assertStringContainsString("Paragraph $i ", $joined);
        }

        $this->assertSame([], TextTools::chunk("  \n\n  "));
    }

    public function test_very_long_sentences_are_split(): void
    {
        $chunks = TextTools::chunk(str_repeat('a', 3000), 1000, 0);
        $this->assertCount(3, $chunks);
    }

    public function test_search_normalization_unifies_kurdish_and_arabic_variants(): void
    {
        $this->assertSame(TextTools::normalizeForSearch('كورد'), TextTools::normalizeForSearch('کورد'));
        $this->assertSame(TextTools::normalizeForSearch('دانی‌شتن'), TextTools::normalizeForSearch('دانیشتن'));
        $this->assertSame(['pulp', 'tooth'], TextTools::searchTokens('Pulp, tooth! a'));
        $this->assertLessThanOrEqual(12, count(TextTools::searchTokens(implode(' ', range(100, 200)))));
    }

    public function test_json_extraction_handles_fences_and_prose(): void
    {
        $this->assertSame(['a' => 1], TextTools::extractJson('```json'."\n".'{"a":1}'."\n".'```'));
        $this->assertSame(['a' => 1], TextTools::extractJson('Here: {"a":1} done'));
        $this->assertNull(TextTools::extractJson('no json here'));
        $this->assertNull(TextTools::extractJson('{broken'));
    }

    public function test_cleaning_removes_control_characters(): void
    {
        $this->assertSame("a b\n\nc", TextTools::clean("a\x00 b\r\n\r\n\r\n\r\nc\x07"));
    }

    public function test_manager_falls_back_to_null_provider_without_keys_and_blocks_fake_in_production(): void
    {
        config(['ai.provider' => 'anthropic', 'ai.providers.anthropic.api_key' => null]);
        $this->assertInstanceOf(NullProvider::class, app(AiManager::class)->provider());
        $this->assertFalse(app(AiManager::class)->isConfigured());

        config(['ai.provider' => 'anthropic', 'ai.providers.anthropic.api_key' => 'k']);
        $this->assertInstanceOf(AnthropicProvider::class, app(AiManager::class)->provider());

        config(['ai.provider' => 'openai', 'ai.providers.openai.api_key' => 'k']);
        $this->assertInstanceOf(OpenAiCompatibleProvider::class, app(AiManager::class)->provider());

        config(['ai.provider' => 'fake']);
        $this->assertInstanceOf(FakeProvider::class, app(AiManager::class)->provider());
        $this->app['env'] = 'production';
        $this->assertInstanceOf(NullProvider::class, app(AiManager::class)->provider());
    }

    public function test_anthropic_complete_sends_key_header_and_parses_usage(): void
    {
        Http::fake(['api.anthropic.com/*' => Http::response([
            'model' => 'm1', 'stop_reason' => 'end_turn',
            'content' => [['type' => 'text', 'text' => 'Hello '], ['type' => 'text', 'text' => 'world']],
            'usage' => ['input_tokens' => 11, 'output_tokens' => 7],
        ])]);

        $provider = new AnthropicProvider(['api_key' => 'sk-x', 'model' => 'm1', 'base_url' => 'https://api.anthropic.com', 'version' => '2023-06-01'], 30);
        $result = $provider->complete(new AiRequest('SYS', [['role' => 'user', 'content' => 'hi']], 100, 0.1));

        $this->assertSame('Hello world', $result->text);
        $this->assertSame([11, 7], [$result->inputTokens, $result->outputTokens]);

        Http::assertSent(function ($request) {
            return $request->url() === 'https://api.anthropic.com/v1/messages'
                && $request->hasHeader('x-api-key', 'sk-x')
                && $request['system'] === 'SYS'
                && $request['stream'] === false
                && $request['messages'][0]['content'] === 'hi';
        });
    }

    public function test_provider_errors_are_mapped_without_leaking_details(): void
    {
        $request = new AiRequest('s', [['role' => 'user', 'content' => 'x']]);

        foreach ([[401, 'AI_AUTH_ERROR'], [429, 'AI_UPSTREAM_BUSY'], [500, 'AI_UNAVAILABLE'], [400, 'AI_PROVIDER_ERROR']] as [$status, $code]) {
            Http::fake(["https://e$status.test/*" => Http::response(['error' => ['message' => 'secret detail sk-x']], $status)]);
            $provider = new AnthropicProvider(['api_key' => 'sk-x', 'model' => 'm', 'base_url' => "https://e$status.test"], 30);

            try {
                $provider->complete($request);
                $this->fail('exception expected');
            } catch (AiException $e) {
                $this->assertSame($code, $e->errorCode);
                $this->assertStringNotContainsString('secret', $e->getMessage());
            }
        }
    }

    public function test_anthropic_stream_is_parsed_and_can_be_halted(): void
    {
        $sse = "event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"model\":\"m1\",\"usage\":{\"input_tokens\":5}}}\n\n"
            ."event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"Hel\"}}\n\n"
            ."event: content_block_delta\ndata: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"lo\"}}\n\n"
            ."event: message_delta\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":2}}\n\n";
        Http::fake(['https://s1.test/*' => Http::response($sse, 200, ['Content-Type' => 'text/event-stream']), 'https://s2.test/*' => Http::response($sse, 200, ['Content-Type' => 'text/event-stream'])]);

        $provider = new AnthropicProvider(['api_key' => 'k', 'model' => 'm1', 'base_url' => 'https://s1.test'], 30);
        $pieces = [];
        $result = $provider->stream(new AiRequest('s', [['role' => 'user', 'content' => 'x']]), function (string $p) use (&$pieces) {
            $pieces[] = $p;
        });

        $this->assertSame(['Hel', 'lo'], $pieces);
        $this->assertSame('Hello', $result->text);
        $this->assertSame([5, 2], [$result->inputTokens, $result->outputTokens]);

        $provider = new AnthropicProvider(['api_key' => 'k', 'model' => 'm1', 'base_url' => 'https://s2.test'], 30);
        $stopped = $provider->stream(new AiRequest('s', [['role' => 'user', 'content' => 'x']]), fn () => false);
        $this->assertSame('Hel', $stopped->text);
    }

    public function test_openai_compatible_complete_and_stream(): void
    {
        Http::fake(['https://example.test/*' => Http::response(['model' => 'g', 'choices' => [['message' => ['content' => 'Hi there'], 'finish_reason' => 'stop']], 'usage' => ['prompt_tokens' => 3, 'completion_tokens' => 2]])]);
        $provider = new OpenAiCompatibleProvider(['api_key' => 'sk-o', 'model' => 'g', 'base_url' => 'https://example.test/v1'], 30);
        $result = $provider->complete(new AiRequest('SYS', [['role' => 'user', 'content' => 'hi']]));

        $this->assertSame('Hi there', $result->text);
        Http::assertSent(fn ($r) => $r->url() === 'https://example.test/v1/chat/completions' && $r->hasHeader('Authorization', 'Bearer sk-o') && $r['messages'][0]['role'] === 'system');

        $sse = "data: {\"choices\":[{\"delta\":{\"content\":\"A\"}}]}\n\ndata: {\"choices\":[{\"delta\":{\"content\":\"B\"}}],\"usage\":{\"prompt_tokens\":4,\"completion_tokens\":2}}\n\ndata: [DONE]\n\n";
        Http::fake(['https://stream.test/*' => Http::response($sse, 200)]);
        $provider = new OpenAiCompatibleProvider(['api_key' => 'sk-o', 'model' => 'g', 'base_url' => 'https://stream.test/v1'], 30);
        $streamed = $provider->stream(new AiRequest('s', [['role' => 'user', 'content' => 'x']]), fn () => true);

        $this->assertSame('AB', $streamed->text);
        $this->assertSame([4, 2], [$streamed->inputTokens, $streamed->outputTokens]);
    }
}
