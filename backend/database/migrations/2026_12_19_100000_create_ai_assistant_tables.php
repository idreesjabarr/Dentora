<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title', 160)->nullable();
            $table->string('language', 5)->nullable();
            $table->timestamp('last_message_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'last_message_at']);
        });

        Schema::create('ai_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained('ai_conversations')->cascadeOnDelete();
            $table->string('role', 12); // user | assistant
            $table->text('content');
            $table->string('status', 12)->default('ok'); // ok | stopped
            $table->json('sources')->nullable();
            $table->string('model', 80)->nullable();
            $table->unsignedInteger('input_tokens')->default(0);
            $table->unsignedInteger('output_tokens')->default(0);
            $table->timestamps();

            $table->index(['conversation_id', 'id']);
        });

        Schema::create('ai_usage_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('feature', 30); // chat | study_* | admin_test
            $table->string('provider', 30)->nullable();
            $table->string('model', 80)->nullable();
            $table->unsignedInteger('input_tokens')->default(0);
            $table->unsignedInteger('output_tokens')->default(0);
            $table->string('status', 20); // ok | error | stopped
            $table->string('error_code', 40)->nullable();
            $table->unsignedInteger('latency_ms')->default(0);
            $table->timestamp('created_at')->useCurrent();

            $table->index(['user_id', 'created_at']);
            $table->index('created_at');
        });

        Schema::create('ai_documents', function (Blueprint $table) {
            $table->id();
            $table->string('title', 200);
            $table->text('description')->nullable();
            $table->string('language', 5)->nullable();
            $table->string('source_type', 12); // text | markdown | pdf
            $table->string('license_note', 300)->nullable();
            $table->string('visibility', 10)->default('all'); // all | staff
            $table->string('status', 12)->default('processing'); // processing | ready | failed | disabled
            $table->unsignedInteger('char_count')->default(0);
            $table->unsignedInteger('chunk_count')->default(0);
            $table->string('content_hash', 64)->unique();
            $table->string('error', 200)->nullable();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['status', 'visibility']);
        });

        Schema::create('ai_document_chunks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('document_id')->constrained('ai_documents')->cascadeOnDelete();
            $table->unsignedInteger('position');
            $table->text('content');
            $table->text('search_text');
            $table->timestamps();

            $table->index(['document_id', 'position']);
        });

        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE ai_document_chunks ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (to_tsvector('simple', search_text)) STORED");
            DB::statement('CREATE INDEX ai_document_chunks_search_idx ON ai_document_chunks USING GIN (search_vector)');
        }

        Schema::create('ai_study_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('type', 20); // summary | quiz | flashcards | plan | explain | translate
            $table->string('title', 200);
            $table->string('topic', 200)->nullable();
            $table->string('language', 5)->nullable();
            $table->json('payload');
            $table->timestamps();

            $table->index(['user_id', 'type', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_study_items');
        Schema::dropIfExists('ai_document_chunks');
        Schema::dropIfExists('ai_documents');
        Schema::dropIfExists('ai_usage_logs');
        Schema::dropIfExists('ai_messages');
        Schema::dropIfExists('ai_conversations');
    }
};
