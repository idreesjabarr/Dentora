<?php

namespace Tests\Feature\Ai;

use App\Models\User;
use App\Services\Ai\FakeProvider;
use Tests\TestCase;

abstract class AiTestCase extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config(['ai.provider' => 'fake', 'ai.enabled' => true]);
        FakeProvider::reset();
    }

    protected function admin(): User
    {
        return $this->makeAppUser('student', 'admin');
    }

    protected function api(User $user, string $method, string $uri, array $data = [])
    {
        return $this->actingAs($user, 'sanctum')->json($method, '/api/v1'.$uri, $data);
    }

    protected function newConversation(User $user, ?string $title = null): int
    {
        return (int) $this->api($user, 'POST', '/ai/conversations', array_filter(['title' => $title]))->assertCreated()->json('data.id');
    }
}
