<?php

namespace Tests\Feature\Ai;

use App\Services\Ai\FakeProvider;

class AiAdminTest extends AiTestCase
{
    public function test_settings_require_the_manage_permission(): void
    {
        foreach (['student', 'dentist', 'instructor'] as $type) {
            $user = $this->makeAppUser($type);
            $this->api($user, 'GET', '/admin/ai/settings')->assertForbidden();
            $this->api($user, 'PATCH', '/admin/ai/settings', ['enabled' => false])->assertForbidden();
            $this->api($user, 'GET', '/admin/ai/usage')->assertForbidden();
            $this->api($user, 'POST', '/admin/ai/test')->assertForbidden();
        }

        $this->api($this->makeAppUser('student', 'moderator'), 'GET', '/admin/ai/settings')->assertForbidden();
    }

    public function test_settings_are_saved_audited_and_never_expose_keys(): void
    {
        config(['ai.providers.anthropic.api_key' => 'sk-secret-value']);
        $admin = $this->admin();

        $json = $this->api($admin, 'PATCH', '/admin/ai/settings', ['daily_messages' => 25, 'model' => 'my-model-1', 'enabled' => true])
            ->assertOk()->assertJsonPath('data.settings.daily_messages', 25)->assertJsonPath('data.settings.model', 'my-model-1')->json();

        $this->assertStringNotContainsString('sk-secret-value', json_encode($json));
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai.settings.updated']);
        $this->api($admin, 'GET', '/admin/ai/settings')->assertJsonPath('data.settings.daily_messages', 25);

        $this->api($admin, 'PATCH', '/admin/ai/settings', ['model' => ''])->assertOk()->assertJsonPath('data.settings.model', null);
    }

    public function test_settings_validation(): void
    {
        $admin = $this->admin();

        $this->api($admin, 'PATCH', '/admin/ai/settings', ['daily_messages' => 0])->assertUnprocessable();
        $this->api($admin, 'PATCH', '/admin/ai/settings', ['per_minute' => 500])->assertUnprocessable();
        $this->api($admin, 'PATCH', '/admin/ai/settings', ['model' => 'bad model; rm -rf'])->assertUnprocessable();
    }

    public function test_model_override_is_sent_to_the_provider_request(): void
    {
        $admin = $this->admin();
        $this->api($admin, 'PATCH', '/admin/ai/settings', ['model' => 'tuned-model'])->assertOk();
        $id = $this->newConversation($admin);
        $this->api($admin, 'POST', "/ai/conversations/$id/messages", ['text' => 'hello'])->assertOk();

        $this->assertSame('tuned-model', FakeProvider::$requests[0]->modelOverride);
    }

    public function test_connection_test_reports_success_and_failure(): void
    {
        $admin = $this->admin();

        $this->api($admin, 'POST', '/admin/ai/test')->assertOk()->assertJsonPath('data.ok', true)->assertJsonPath('data.provider', 'fake');
        $this->assertDatabaseHas('ai_usage_logs', ['feature' => 'admin_test', 'status' => 'ok']);

        config(['ai.provider' => 'none']);
        $this->api($admin, 'POST', '/admin/ai/test')->assertStatus(503)->assertJsonPath('error.code', 'AI_NOT_CONFIGURED');
    }

    public function test_usage_summary_counts_requests_errors_and_users(): void
    {
        $admin = $this->admin();
        $student = $this->makeAppUser('student');
        $id = $this->newConversation($student);
        $this->api($student, 'POST', "/ai/conversations/$id/messages", ['text' => 'one'])->assertOk();
        $this->api($student, 'POST', "/ai/conversations/$id/messages", ['text' => 'FORCE_FAIL'])->assertStatus(503);

        $data = $this->api($admin, 'GET', '/admin/ai/usage?days=7')->assertOk()->json('data');

        $this->assertSame(1, $data['totals']['chat_requests']);
        $this->assertSame(1, $data['totals']['errors']);
        $this->assertSame(1, $data['totals']['active_users']);
        $this->assertSame('AI_UNAVAILABLE', $data['errors'][0]['code']);
        $this->assertSame($student->name, $data['top_users'][0]['name']);
    }

    public function test_provider_keys_are_not_in_the_frontend_facing_status(): void
    {
        config(['ai.provider' => 'anthropic', 'ai.providers.anthropic.api_key' => 'sk-top-secret']);
        $student = $this->makeAppUser('student');

        $body = $this->api($student, 'GET', '/ai/status')->assertOk()->getContent();

        $this->assertStringNotContainsString('sk-top-secret', $body);
    }
}
