<?php

namespace App\Services;

use App\Jobs\ExtractDocumentTextJob;
use App\Models\AuditLog;
use App\Models\Document;
use App\Models\DocumentVersion;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DocumentWorkflowService
{
    /**
     * Allowed finite state machine transitions.
     */
    private const TRANSITIONS = [
        'draft' => ['pending_approval'],
        'pending_approval' => ['approved', 'draft'],
        'approved' => ['archived', 'draft'],
        'archived' => ['draft'],
    ];

    public function transitionStatus(
        Document $document,
        string $targetStatus,
        User $actor,
        ?string $comment = null,
        ?string $ipAddress = null,
        ?string $userAgent = null
    ): Document {
        $currentStatus = $document->status;
        $allowedNext = self::TRANSITIONS[$currentStatus] ?? [];

        if (! in_array($targetStatus, $allowedNext, true)) {
            throw ValidationException::withMessages([
                'status' => ["Invalid workflow transition from '{$currentStatus}' to '{$targetStatus}'."],
            ]);
        }

        // Only admins or managers can move a document into 'approved'
        if ($targetStatus === 'approved' && ! in_array($actor->role, ['admin', 'manager'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Only managers or administrators can approve documents.'],
            ]);
        }

        return DB::transaction(function () use ($document, $currentStatus, $targetStatus, $actor, $comment, $ipAddress, $userAgent) {
            $document->update(['status' => $targetStatus]);

            AuditLog::create([
                'actor_id' => $actor->id,
                'action' => 'document.status_changed',
                'auditable_type' => 'document',
                'auditable_id' => $document->id,
                'old_values' => ['status' => $currentStatus],
                'new_values' => [
                    'status' => $targetStatus,
                    'comment' => $comment,
                ],
                'ip_address' => $ipAddress,
                'user_agent' => $userAgent,
            ]);

            return $document->fresh(['currentVersion']);
        });
    }

    public function rollbackToVersion(
        Document $document,
        DocumentVersion $targetVersion,
        User $actor,
        ?string $ipAddress = null,
        ?string $userAgent = null
    ): Document {
        if ($targetVersion->document_id !== $document->id) {
            throw ValidationException::withMessages([
                'version_id' => ['Target version does not belong to this document.'],
            ]);
        }

        if ($document->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Document must be in draft status before rolling back versions.'],
            ]);
        }

        return DB::transaction(function () use ($document, $targetVersion, $actor, $ipAddress, $userAgent) {
            $previousVersionId = $document->current_version_id;

            $document->update(['current_version_id' => $targetVersion->id]);

            AuditLog::create([
                'actor_id' => $actor->id,
                'action' => 'document.version_rolled_back',
                'auditable_type' => 'document',
                'auditable_id' => $document->id,
                'old_values' => ['current_version_id' => $previousVersionId],
                'new_values' => [
                    'current_version_id' => $targetVersion->id,
                    'restored_version_number' => $targetVersion->version_number,
                ],
                'ip_address' => $ipAddress,
                'user_agent' => $userAgent,
            ]);

            ExtractDocumentTextJob::dispatch($targetVersion->id)->afterCommit();

            return $document->fresh(['currentVersion', 'versions']);
        });
    }
}
