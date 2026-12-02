<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('role', 32)->default('member')->after('email'); // admin, manager, member
            $table->string('department')->nullable()->index()->after('role');
        });

        Schema::create('resource_permissions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('resource_type', 32); // 'folder' or 'document'
            $table->uuid('resource_id');
            $table->string('grantee_type', 32); // 'user' or 'department'
            $table->string('grantee_id', 64);   // user ID or department slug
            $table->string('access_level', 32); // 'view' or 'manage'
            $table->foreignId('granted_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->index(['resource_type', 'resource_id']);
            $table->unique(['resource_type', 'resource_id', 'grantee_type', 'grantee_id'], 'resource_grantee_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('resource_permissions');
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['role', 'department']);
        });
    }
};
