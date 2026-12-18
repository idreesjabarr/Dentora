<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clinical_specialties', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 80)->unique();
            $table->string('name_ku', 140)->nullable();
            $table->string('name_ar', 140)->nullable();
            $table->string('name_en', 140);
            $table->text('description_ku')->nullable();
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            // Optional per-specialty publication requirements (section keys).
            $table->json('required_sections')->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['is_active', 'position']);
        });

        Schema::create('clinical_categories', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 80)->unique();
            $table->string('name_ku', 140)->nullable();
            $table->string('name_ar', 140)->nullable();
            $table->string('name_en', 140);
            $table->text('description_ku')->nullable();
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['is_active', 'position']);
        });

        Schema::create('clinical_tags', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 80)->unique();
            $table->string('name_ku', 120)->nullable();
            $table->string('name_ar', 120)->nullable();
            $table->string('name_en', 120);
            $table->timestamps();
        });

        Schema::create('clinical_cases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('author_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('specialty_id')->nullable()->constrained('clinical_specialties')->nullOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('clinical_categories')->nullOnDelete();
            $table->string('status', 20)->default('draft')->index();
            $table->string('language', 5)->default('ku');
            $table->string('title_ku', 220)->nullable();
            $table->string('title_ar', 220)->nullable();
            $table->string('title_en', 220)->nullable();
            $table->text('summary_ku')->nullable();
            $table->text('summary_ar')->nullable();
            $table->text('summary_en')->nullable();
            $table->string('diagnosis', 255)->nullable();
            $table->string('keywords', 500)->nullable();
            $table->string('difficulty', 20)->default('intermediate');
            $table->longText('overview')->nullable();
            $table->longText('chief_complaint')->nullable();
            $table->longText('history')->nullable();
            $table->json('examination')->nullable();
            $table->json('diagnostics')->nullable();
            $table->json('treatment_planning')->nullable();
            $table->json('outcome')->nullable();
            $table->longText('discussion')->nullable();
            $table->json('learning_points')->nullable();
            $table->json('references')->nullable();
            $table->boolean('consent_confirmed')->default(false);
            $table->timestamp('consent_confirmed_at')->nullable();
            $table->boolean('is_featured')->default(false);
            $table->unsignedInteger('views_count')->default(0);
            $table->unsignedInteger('bookmarks_count')->default(0);
            $table->unsignedInteger('comments_count')->default(0);
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'published_at']);
            $table->index(['specialty_id', 'status']);
            $table->index(['category_id', 'status']);
            $table->index(['author_id', 'status']);
            $table->index(['difficulty', 'status']);
            $table->index(['language', 'status']);
            $table->index(['is_featured', 'status']);
            $table->index('views_count');
        });

        Schema::create('clinical_case_tag', function (Blueprint $table) {
            $table->foreignId('clinical_case_id')->constrained('clinical_cases')->cascadeOnDelete();
            $table->foreignId('clinical_tag_id')->constrained('clinical_tags')->cascadeOnDelete();
            $table->timestamps();
            $table->primary(['clinical_case_id', 'clinical_tag_id']);
        });

        Schema::create('clinical_case_steps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('clinical_case_id')->constrained('clinical_cases')->cascadeOnDelete();
            $table->string('title', 200);
            $table->longText('description')->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();
            $table->index(['clinical_case_id', 'position']);
        });

        Schema::create('clinical_case_images', function (Blueprint $table) {
            $table->id();
            $table->foreignId('clinical_case_id')->constrained('clinical_cases')->cascadeOnDelete();
            $table->foreignId('step_id')->nullable()->constrained('clinical_case_steps')->nullOnDelete();
            $table->string('path');
            $table->string('thumbnail_path')->nullable();
            $table->string('media_type', 40)->default('intraoral_photo');
            $table->string('caption', 400)->nullable();
            $table->text('description')->nullable();
            $table->string('stage', 80)->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->unsignedInteger('width')->nullable();
            $table->unsignedInteger('height')->nullable();
            $table->unsignedInteger('size_bytes')->default(0);
            $table->string('mime', 80)->nullable();
            $table->string('status', 20)->default('active');
            $table->foreignId('removed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('removed_at')->nullable();
            $table->timestamps();
            $table->index(['clinical_case_id', 'position']);
            $table->index(['clinical_case_id', 'status']);
            $table->index('step_id');
        });

        Schema::create('clinical_case_reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('clinical_case_id')->constrained('clinical_cases')->cascadeOnDelete();
            $table->foreignId('reviewer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 40)->index();
            $table->string('from_status', 20)->nullable();
            $table->string('to_status', 20)->nullable();
            $table->text('comment')->nullable();
            $table->boolean('is_internal')->default(false);
            $table->timestamp('created_at')->useCurrent();
            $table->index(['clinical_case_id', 'created_at']);
        });

        Schema::create('clinical_case_reviewers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('clinical_case_id')->constrained('clinical_cases')->cascadeOnDelete();
            $table->foreignId('reviewer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['clinical_case_id', 'reviewer_id']);
            $table->index('reviewer_id');
        });

        Schema::create('clinical_case_bookmarks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('clinical_case_id')->constrained('clinical_cases')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['clinical_case_id', 'user_id']);
            $table->index(['user_id', 'created_at']);
        });

        Schema::create('clinical_case_comments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('clinical_case_id')->constrained('clinical_cases')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('parent_id')->nullable()->constrained('clinical_case_comments')->cascadeOnDelete();
            $table->text('body');
            $table->string('status', 20)->default('published')->index();
            $table->timestamp('edited_at')->nullable();
            $table->timestamps();
            $table->index(['clinical_case_id', 'created_at']);
            $table->index(['clinical_case_id', 'status']);
            $table->index(['user_id', 'created_at']);
            $table->index('parent_id');
        });

        Schema::create('clinical_case_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('reporter_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('clinical_case_id')->nullable()->constrained('clinical_cases')->cascadeOnDelete();
            $table->foreignId('comment_id')->nullable()->constrained('clinical_case_comments')->cascadeOnDelete();
            $table->string('reason', 40);
            $table->text('details')->nullable();
            $table->string('status', 20)->default('open')->index();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('resolution_note')->nullable();
            $table->timestamps();
            $table->index(['status', 'created_at']);
            $table->index('clinical_case_id');
            $table->index('comment_id');
        });

        Schema::create('clinical_case_view_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('clinical_case_id')->constrained('clinical_cases')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('viewer_hash', 80)->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['clinical_case_id', 'created_at']);
            $table->index(['user_id', 'created_at']);
            $table->index(['clinical_case_id', 'viewer_hash', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('clinical_case_view_events');
        Schema::dropIfExists('clinical_case_reports');
        Schema::dropIfExists('clinical_case_comments');
        Schema::dropIfExists('clinical_case_bookmarks');
        Schema::dropIfExists('clinical_case_reviewers');
        Schema::dropIfExists('clinical_case_reviews');
        Schema::dropIfExists('clinical_case_images');
        Schema::dropIfExists('clinical_case_steps');
        Schema::dropIfExists('clinical_case_tag');
        Schema::dropIfExists('clinical_cases');
        Schema::dropIfExists('clinical_tags');
        Schema::dropIfExists('clinical_categories');
        Schema::dropIfExists('clinical_specialties');
    }
};
