<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Hierarchical Folders
        Schema::create('folders', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('parent_id')->nullable()->index();
            $table->foreignId('owner_id')->constrained('users')->restrictOnDelete();
            $table->string('name');
            $table->string('department')->nullable()->index();
            $table->boolean('inherit_permissions')->default(true);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::table('folders', function (Blueprint $table) {
            $table->foreign('parent_id')->references('id')->on('folders')->nullOnDelete();
        });

        // Atomic Yearly Sequence Table for DOC-YYYY-NNNN
        Schema::create('document_sequences', function (Blueprint $table) {
            $table->unsignedSmallInteger('year')->primary();
            $table->unsignedBigInteger('last_value')->default(0);
        });

        // Logical Document Container
        Schema::create('documents', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('reference_code', 32)->unique(); // e.g., DOC-2026-0001
            $table->uuid('folder_id')->nullable()->index();
            $table->foreignId('owner_id')->constrained('users')->restrictOnDelete();
            $table->uuid('current_version_id')->nullable()->index();
            $table->string('title');
            $table->text('description')->nullable();
            $table->string('status', 32)->default('draft')->index(); // draft, pending_approval, approved, archived
            $table->jsonb('tags')->default('[]');
            $table->jsonb('metadata')->default('{}');
            $table->text('searchable_text')->nullable(); // Populated from extracted file text
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('folder_id')->references('id')->on('folders')->nullOnDelete();
        });

        // PostgreSQL Native Full-Text Search (tsvector + GIN index)
        DB::statement("
            ALTER TABLE documents
            ADD COLUMN search_vector tsvector
            GENERATED ALWAYS AS (
                setweight(to_tsvector('english', coalesce(reference_code, '')), 'A') ||
                setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
                setweight(to_tsvector('english', coalesce(description, '')), 'B') ||
                setweight(to_tsvector('english', coalesce(searchable_text, '')), 'C')
            ) STORED
        ");

        DB::statement('CREATE INDEX documents_search_vector_gin_idx ON documents USING GIN (search_vector)');
        DB::statement('CREATE INDEX documents_tags_gin_idx ON documents USING GIN (tags)');
    }

    public function down(): void
    {
        Schema::dropIfExists('documents');
        Schema::dropIfExists('document_sequences');
        Schema::dropIfExists('folders');
    }
};
