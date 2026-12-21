<?php

namespace Tests\Feature\Ai;

use App\Models\AiMessage;
use App\Models\AiUsageLog;
use App\Services\Ai\AiSettings;
use App\Services\Ai\FakeProvider;

class AiChatTest extends AiTestCase
{
    public function test_guests_cannot_use_the_assistant(): void
    {
        $this->getJson('/api/v1/ai/status')->assertUnauthorized();
        $this->postJson('/api/v1/ai/conversations')->assertUnauthorized();
    }

    public function test_every_account_type_may_use_the_assistant(): void
    {
        foreach (['student', 'dentist', 'specialist', 'instructor'] as $type) {
            $user = $this->makeAppUser($type);
            $this->api($user, 'GET', '/ai/status')->assertOk()->assertJsonPath('data.available', true);
        }
    }

    public function test_status_reports_missing_configuration_without_secrets(): void
    {
        config(['ai.provider' => 'none']);
        $user = $this->makeAppUser('student');

        $json = $this->api($user, 'GET', '/ai/status')->assertOk()->assertJsonPath('data.configured', false)->assertJsonPath('data.available', false)->json();

        $this->assertStringNotContainsString('api_key', json_encode($json));
    }

    public function test_user_can_create_list_rename_and_delete_conversations(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user, 'Pulp anatomy');

        $this->api($user, 'GET', '/ai/conversations')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Pulp anatomy');
        $this->api($user, 'PATCH', "/ai/conversations/$id", ['title' => 'Renamed'])->assertOk()->assertJsonPath('data.title', 'Renamed');
        $this->api($user, 'DELETE', "/ai/conversations/$id")->assertOk();
        $this->api($user, 'GET', "/ai/conversations/$id")->assertNotFound();
    }

    public function test_conversations_are_private_to_their_owner(): void
    {
        $alice = $this->makeAppUser('student');
        $bob = $this->makeAppUser('dentist');
        $id = $this->newConversation($alice, 'Private');

        $this->api($bob, 'GET', "/ai/conversations/$id")->assertNotFound();
        $this->api($bob, 'PATCH', "/ai/conversations/$id", ['title' => 'x'])->assertNotFound();
        $this->api($bob, 'DELETE', "/ai/conversations/$id")->assertNotFound();
        $this->api($bob, 'POST', "/ai/conversations/$id/messages", ['text' => 'hello'])->assertNotFound();
        $this->api($bob, 'GET', '/ai/conversations')->assertJsonCount(0, 'data');
    }

    public function test_sending_a_message_stores_both_sides_sets_title_and_logs_usage(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);
        FakeProvider::queue('Enamel is the hardest tissue in the human body.');

        $response = $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'What is enamel?', 'language' => 'en'])
            ->assertOk()
            ->assertJsonPath('data.assistant_message.content', 'Enamel is the hardest tissue in the human body.')
            ->assertJsonPath('data.assistant_message.grounded', false)
            ->assertJsonPath('data.user_message.role', 'user');

        $this->assertSame('What is enamel?', $response->json('data.conversation.title'));
        $this->assertSame(2, AiMessage::where('conversation_id', $id)->count());
        $this->assertDatabaseHas('ai_usage_logs', ['user_id' => $user->id, 'feature' => 'chat', 'status' => 'ok']);
        $this->api($user, 'GET', "/ai/conversations/$id")->assertJsonCount(2, 'data.messages');
    }

    public function test_system_prompt_contains_safety_rules_language_and_audience(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);

        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'سڵاو', 'language' => 'ku'])->assertOk();

        $system = FakeProvider::$requests[0]->system;
        $this->assertStringContainsString('Kurdish Sorani', $system);
        $this->assertStringContainsString('a dental student', $system);
        $this->assertStringContainsString('Do not give a diagnosis', $system);
        $this->assertStringContainsString('Never invent references', $system);
        $this->assertStringContainsString('no verified DENTORA source was used', $system);
    }

    public function test_message_validation(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);

        $this->api($user, 'POST', "/ai/conversations/$id/messages", [])->assertUnprocessable();
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => '   '])->assertUnprocessable();
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => str_repeat('a', 4001)])->assertUnprocessable()->assertJsonPath('error.code', 'AI_MESSAGE_TOO_LONG');
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'hi', 'language' => 'fr'])->assertUnprocessable();
        $this->assertSame(0, AiMessage::count());
    }

    public function test_unconfigured_and_disabled_states_return_clear_errors(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);

        config(['ai.provider' => 'none']);
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'hello'])->assertStatus(503)->assertJsonPath('error.code', 'AI_NOT_CONFIGURED');

        config(['ai.provider' => 'fake']);
        AiSettings::update(['enabled' => false]);
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'hello'])->assertStatus(503)->assertJsonPath('error.code', 'AI_DISABLED');
    }

    public function test_provider_failure_keeps_the_question_and_retry_answers_it(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);

        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'FORCE_FAIL please'])->assertStatus(503)->assertJsonPath('error.code', 'AI_UNAVAILABLE');
        $this->assertSame(1, AiMessage::where('conversation_id', $id)->where('role', 'user')->count());
        $this->assertSame(0, AiMessage::where('conversation_id', $id)->where('role', 'assistant')->count());
        $this->assertDatabaseHas('ai_usage_logs', ['feature' => 'chat', 'status' => 'error', 'error_code' => 'AI_UNAVAILABLE']);

        AiMessage::where('conversation_id', $id)->update(['content' => 'Retry me']);
        FakeProvider::queue('Second try works.');
        $this->api($user, 'POST', "/ai/conversations/$id/regenerate")->assertOk()->assertJsonPath('data.assistant_message.content', 'Second try works.');
    }

    public function test_regenerate_replaces_the_previous_answer(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);
        FakeProvider::queue('First answer', 'Better answer');

        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'Explain caries'])->assertOk();
        $this->api($user, 'POST', "/ai/conversations/$id/regenerate")->assertOk()->assertJsonPath('data.assistant_message.content', 'Better answer');

        $contents = AiMessage::where('conversation_id', $id)->orderBy('id')->pluck('content')->all();
        $this->assertSame(['Explain caries', 'Better answer'], $contents);
    }

    public function test_regenerate_without_a_question_is_rejected(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);

        $this->api($user, 'POST', "/ai/conversations/$id/regenerate")->assertUnprocessable()->assertJsonPath('error.code', 'AI_NOTHING_TO_RETRY');
    }

    public function test_history_is_sent_to_the_provider_in_order(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);
        FakeProvider::queue('A1', 'A2');

        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'Q1'])->assertOk();
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'Q2'])->assertOk();

        $roles = array_column(FakeProvider::$requests[1]->messages, 'role');
        $this->assertSame(['user', 'assistant', 'user'], $roles);
        $this->assertSame('Q2', FakeProvider::$requests[1]->messages[2]['content']);
    }

    public function test_daily_limit_blocks_regular_users_but_not_admins(): void
    {
        AiSettings::update(['daily_messages' => 2]);
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);

        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'one'])->assertOk();
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'two'])->assertOk();
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'three'])->assertStatus(429)->assertJsonPath('error.code', 'AI_DAILY_LIMIT');
        $this->api($user, 'GET', '/ai/status')->assertJsonPath('data.quota.messages_remaining', 0);

        $admin = $this->admin();
        $adminConversation = $this->newConversation($admin);
        foreach (['a', 'b', 'c'] as $text) {
            $this->api($admin, 'POST', "/ai/conversations/$adminConversation/messages", ['text' => $text])->assertOk();
        }
    }

    public function test_per_minute_rate_limit_applies(): void
    {
        AiSettings::update(['per_minute' => 2]);
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);

        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'one'])->assertOk();
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'two'])->assertOk();
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'three'])->assertStatus(429);
    }

    public function test_personal_data_is_flagged_and_the_model_is_told_not_to_repeat_it(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);

        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'My patient phone is +964 750 123 4567, what now?'])
            ->assertOk()->assertJsonPath('data.privacy_warning', true);

        $this->assertStringContainsString('anonymize', FakeProvider::$requests[0]->system);
    }

    public function test_streaming_returns_meta_deltas_and_done_events_and_stores_the_answer(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);
        FakeProvider::queue('Streamed answer about pulp.');

        $content = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/ai/conversations/$id/stream", ['text' => 'Tell me about pulp'])
            ->assertOk()->assertHeader('Content-Type', 'text/event-stream; charset=UTF-8')
            ->streamedContent();

        $this->assertStringContainsString('event: meta', $content);
        $this->assertStringContainsString('event: delta', $content);
        $this->assertStringContainsString('event: done', $content);
        $this->assertStringContainsString('Streamed', $content);
        $this->assertSame('Streamed answer about pulp.', AiMessage::where('conversation_id', $id)->where('role', 'assistant')->value('content'));
        $this->assertDatabaseHas('ai_usage_logs', ['feature' => 'chat', 'status' => 'ok']);
    }

    public function test_streaming_failure_is_reported_as_an_error_event(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);

        $content = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/ai/conversations/$id/stream", ['text' => 'FORCE_FAIL'])->streamedContent();

        $this->assertStringContainsString('event: error', $content);
        $this->assertStringContainsString('AI_UNAVAILABLE', $content);
        $this->assertSame(0, AiMessage::where('role', 'assistant')->count());
    }

    public function test_stopping_a_stream_keeps_the_partial_answer(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);
        $service = app(\App\Services\Ai\AiChatService::class);
        FakeProvider::queue('one two three four five');

        $turn = $service->startTurn(\App\Models\AiConversation::findOrFail($id), $user, 'count', 'en');
        $count = 0;
        $message = $service->streamTurn($turn, function () use (&$count) {
            return ++$count < 2 ? true : false;
        });

        $this->assertSame('stopped', $message->status);
        $this->assertSame('one two ', $message->content);
        $this->assertDatabaseHas('ai_usage_logs', ['feature' => 'chat', 'status' => 'stopped']);
    }

    public function test_usage_is_recorded_per_user(): void
    {
        $user = $this->makeAppUser('student');
        $id = $this->newConversation($user);
        $this->api($user, 'POST', "/ai/conversations/$id/messages", ['text' => 'hello'])->assertOk();

        $this->assertSame(1, AiUsageLog::where('user_id', $user->id)->count());
        $this->assertGreaterThan(0, AiUsageLog::first()->output_tokens);
    }

    public function test_clearing_all_conversations_requires_confirmation(): void
    {
        $user = $this->makeAppUser('student');
        $this->newConversation($user);
        $this->newConversation($user);

        $this->api($user, 'DELETE', '/ai/conversations')->assertUnprocessable();
        $this->api($user, 'DELETE', '/ai/conversations', ['confirm' => true])->assertOk()->assertJsonPath('data.deleted', 2);
    }
}
