<?php

namespace App\Jobs;

use App\Models\DocumentVersion;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;

class ExtractDocumentTextJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public string $versionId) {}

    public function handle(): void
    {
        $version = DocumentVersion::with('document')->find($this->versionId);
        if (! $version || ! $version->document) {
            return;
        }

        // Only update searchable_text if this is still the active version
        if ($version->document->current_version_id !== $version->id) {
            return;
        }

        $tempPath = tempnam(sys_get_temp_dir(), 'dms_extract_');

        try {
            $stream = Storage::disk($version->storage_disk)->readStream($version->storage_path);
            if (! $stream) {
                return;
            }

            file_put_contents($tempPath, stream_get_contents($stream));
            fclose($stream);

            $extractedText = match ($version->mime_type) {
                'application/pdf' => $this->extractPdfText($tempPath),
                'text/plain', 'text/csv' => mb_substr((string) file_get_contents($tempPath), 0, 500_000),
                default => null,
            };

            if ($extractedText !== null) {
                // Clean invalid UTF-8 bytes before saving to PostgreSQL
                $cleanText = mb_convert_encoding(trim($extractedText), 'UTF-8', 'UTF-8');
                $version->document->update(['searchable_text' => $cleanText]);
            }
        } catch (\Throwable $e) {
            Log::warning('Document text extraction failed', [
                'version_id' => $this->versionId,
                'error' => $e->getMessage(),
            ]);
        } finally {
            @unlink($tempPath);
        }
    }

    private function extractPdfText(string $filePath): ?string
    {
        $process = new Process(['pdftotext', '-enc', 'UTF-8', '-nopgbrk', $filePath, '-']);
        $process->setTimeout(30);
        $process->run();

        if (! $process->isSuccessful()) {
            return null;
        }

        return mb_substr($process->getOutput(), 0, 500_000);
    }
}
