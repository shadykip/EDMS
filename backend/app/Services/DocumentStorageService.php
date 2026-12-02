<?php

namespace App\Services;

use App\Jobs\ExtractDocumentTextJob;
use App\Models\AuditLog;
use App\Models\Document;
use App\Models\DocumentVersion;
use App\Models\User;
use Aws\S3\S3Client;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class DocumentStorageService
{
    /**
     * Strict allowlist of verified magic-byte MIME types (SVG/HTML/JS excluded to prevent XSS).
     */
    public const ALLOWED_MIME_TYPES = [
        'application/pdf' => 'pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'docx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' => 'xlsx',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation' => 'pptx',
        'image/png' => 'png',
        'image/jpeg' => 'jpg',
        'image/webp' => 'webp',
        'text/plain' => 'txt',
        'text/csv' => 'csv',
    ];

    public function __construct(
        private readonly DocumentReferenceGenerator $referenceGenerator
    ) {}

    /**
     * Upload a new document with Zero-Trust magic-byte verification and atomic reference ID generation.
     */
    public function storeNewDocument(
        UploadedFile $file,
        User $actor,
        array $attributes,
        ?string $ipAddress = null,
        ?string $userAgent = null
    ): Document {
        $verifiedMime = $this->verifyMagicBytes($file);
        $sha256 = hash_file('sha256', $file->getRealPath());
        $fileSize = $file->getSize();
        $originalName = basename($file->getClientOriginalName());

        $storagePath = sprintf(
            'vault/%s/%s.bin',
            now()->format('Y/m'),
            Str::uuid7()->toString()
        );

        // Stream binary to private MinIO vault
        $stream = fopen($file->getRealPath(), 'rb');
        $uploaded = Storage::disk('s3')->put($storagePath, $stream, [
            'visibility' => 'private',
            'ContentType' => $verifiedMime,
        ]);
        if (is_resource($stream)) {
            fclose($stream);
        }

        if (! $uploaded) {
            throw new \RuntimeException('Failed to write encrypted object to MinIO storage.');
        }

        try {
            return DB::transaction(function () use (
                $actor,
                $attributes,
                $storagePath,
                $originalName,
                $verifiedMime,
                $fileSize,
                $sha256,
                $ipAddress,
                $userAgent
            ) {
                $referenceCode = $this->referenceGenerator->next();

                $document = Document::create([
                    'reference_code' => $referenceCode,
                    'folder_id' => $attributes['folder_id'] ?? null,
                    'owner_id' => $actor->id,
                    'title' => $attributes['title'],
                    'description' => $attributes['description'] ?? null,
                    'status' => 'draft',
                    'tags' => $attributes['tags'] ?? [],
                    'metadata' => $attributes['metadata'] ?? [],
                ]);

                $version = DocumentVersion::create([
                    'document_id' => $document->id,
                    'version_number' => 1,
                    'storage_disk' => 's3',
                    'storage_path' => $storagePath,
                    'original_filename' => $originalName,
                    'mime_type' => $verifiedMime,
                    'file_size' => $fileSize,
                    'sha256_hash' => $sha256,
                    'uploaded_by' => $actor->id,
                    'change_summary' => 'Initial upload',
                ]);

                $document->update(['current_version_id' => $version->id]);

                AuditLog::create([
                    'actor_id' => $actor->id,
                    'action' => 'document.created',
                    'auditable_type' => 'document',
                    'auditable_id' => $document->id,
                    'new_values' => [
                        'reference_code' => $referenceCode,
                        'title' => $document->title,
                        'version' => 1,
                        'sha256_hash' => $sha256,
                    ],
                    'ip_address' => $ipAddress,
                    'user_agent' => $userAgent,
                ]);

                ExtractDocumentTextJob::dispatch($version->id)->afterCommit();

                return $document->load('currentVersion');
            });
        } catch (\Throwable $e) {
            // Rollback orphan object in MinIO if DB transaction fails
            Storage::disk('s3')->delete($storagePath);
            throw $e;
        }
    }

    /**
     * Upload a new version of an existing document (never overwrites prior versions).
     */
    public function storeNewVersion(
        Document $document,
        UploadedFile $file,
        User $actor,
        ?string $changeSummary = null,
        ?string $ipAddress = null,
        ?string $userAgent = null
    ): DocumentVersion {
        $verifiedMime = $this->verifyMagicBytes($file);
        $sha256 = hash_file('sha256', $file->getRealPath());
        $fileSize = $file->getSize();
        $originalName = basename($file->getClientOriginalName());

        $storagePath = sprintf(
            'vault/%s/%s.bin',
            now()->format('Y/m'),
            Str::uuid7()->toString()
        );

        $stream = fopen($file->getRealPath(), 'rb');
        Storage::disk('s3')->put($storagePath, $stream, [
            'visibility' => 'private',
            'ContentType' => $verifiedMime,
        ]);
        if (is_resource($stream)) {
            fclose($stream);
        }

        try {
            return DB::transaction(function () use (
                $document,
                $actor,
                $storagePath,
                $originalName,
                $verifiedMime,
                $fileSize,
                $sha256,
                $changeSummary,
                $ipAddress,
                $userAgent
            ) {
                // Lock document row to prevent concurrent version number collisions
                $lockedDoc = Document::whereKey($document->id)->lockForUpdate()->firstOrFail();
                $nextVersionNumber = ((int) $lockedDoc->versions()->max('version_number')) + 1;

                $version = DocumentVersion::create([
                    'document_id' => $lockedDoc->id,
                    'version_number' => $nextVersionNumber,
                    'storage_disk' => 's3',
                    'storage_path' => $storagePath,
                    'original_filename' => $originalName,
                    'mime_type' => $verifiedMime,
                    'file_size' => $fileSize,
                    'sha256_hash' => $sha256,
                    'uploaded_by' => $actor->id,
                    'change_summary' => $changeSummary ?? "Uploaded version {$nextVersionNumber}",
                ]);

                $lockedDoc->update([
                    'current_version_id' => $version->id,
                    'status' => 'draft', // Reset to draft upon new revision
                ]);

                AuditLog::create([
                    'actor_id' => $actor->id,
                    'action' => 'document.version_uploaded',
                    'auditable_type' => 'document',
                    'auditable_id' => $lockedDoc->id,
                    'new_values' => [
                        'version_number' => $nextVersionNumber,
                        'sha256_hash' => $sha256,
                        'change_summary' => $version->change_summary,
                    ],
                    'ip_address' => $ipAddress,
                    'user_agent' => $userAgent,
                ]);

                ExtractDocumentTextJob::dispatch($version->id)->afterCommit();

                return $version;
            });
        } catch (\Throwable $e) {
            Storage::disk('s3')->delete($storagePath);
            throw $e;
        }
    }

    /**
     * Generate a 60-second pre-signed URL for inline browser preview or attachment download.
     */
    public function generatePresignedUrl(
        DocumentVersion $version,
        User $actor,
        bool $download = false,
        ?string $ipAddress = null,
        ?string $userAgent = null
    ): string {
        $client = new S3Client([
            'version' => 'latest',
            'region' => config('filesystems.disks.s3.region', 'us-east-1'),
            'endpoint' => config('filesystems.disks.s3.endpoint'),
            'use_path_style_endpoint' => true,
            'credentials' => [
                'key' => config('filesystems.disks.s3.key'),
                'secret' => config('filesystems.disks.s3.secret'),
            ],
        ]);

        $disposition = $download
            ? 'attachment; filename="' . addslashes($version->original_filename) . '"'
            : 'inline; filename="' . addslashes($version->original_filename) . '"';

        $command = $client->getCommand('GetObject', [
            'Bucket' => config('filesystems.disks.s3.bucket'),
            'Key' => $version->storage_path,
            'ResponseContentDisposition' => $disposition,
            'ResponseContentType' => $version->mime_type,
        ]);

        $presignedRequest = $client->createPresignedRequest($command, '+60 seconds');
        $internalUrl = (string) $presignedRequest->getUri();

        // Rewrite internal Docker endpoint (http://minio:9000) to Nginx proxy path (/storage-vault)
        $publicUrl = str_replace(
            rtrim((string) config('filesystems.disks.s3.endpoint'), '/'),
            rtrim((string) config('app.url'), '/') . '/storage-vault',
            $internalUrl
        );

        AuditLog::create([
            'actor_id' => $actor->id,
            'action' => $download ? 'document.downloaded' : 'document.previewed',
            'auditable_type' => 'document',
            'auditable_id' => $version->document_id,
            'new_values' => [
                'version_id' => $version->id,
                'version_number' => $version->version_number,
            ],
            'ip_address' => $ipAddress,
            'user_agent' => $userAgent,
        ]);

        return $publicUrl;
    }

    /**
     * Inspect binary magic bytes using PHP fileinfo (ignores client MIME headers/extensions).
     */
    private function verifyMagicBytes(UploadedFile $file): string
    {
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = $finfo->file($file->getRealPath());

        if (! $detectedMime || ! array_key_exists($detectedMime, self::ALLOWED_MIME_TYPES)) {
            throw ValidationException::withMessages([
                'file' => ["Unsupported or unsafe file signature detected ({$detectedMime})."],
            ]);
        }

        return $detectedMime;
    }
}
