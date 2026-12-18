<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            $table->string('username', 40)->nullable()->unique()->after('full_name');
            $table->string('professional_title', 120)->nullable()->after('specialisation');
            $table->text('bio')->nullable()->after('professional_title');
            $table->unsignedSmallInteger('graduation_year')->nullable()->after('academic_year');
            $table->string('contact_email', 120)->nullable()->after('city');
            $table->string('contact_phone', 30)->nullable()->after('contact_email');
            $table->boolean('show_contact_email')->default(false)->after('contact_phone');
            $table->boolean('show_contact_phone')->default(false)->after('show_contact_email');
            $table->index('specialisation');
            $table->index('graduation_year');
        });
    }

    public function down(): void
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            $table->dropIndex(['specialisation']);
            $table->dropIndex(['graduation_year']);
            $table->dropUnique(['username']);
            $table->dropColumn([
                'username', 'professional_title', 'bio', 'graduation_year',
                'contact_email', 'contact_phone', 'show_contact_email', 'show_contact_phone',
            ]);
        });
    }
};
