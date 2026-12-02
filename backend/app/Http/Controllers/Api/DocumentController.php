<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Document;
use App\Models\DocumentVersion;
use App\Models\Folder;
use App\Services\DocumentStorageService;
use App\Services\DocumentWorkflowService;
use App\Services\PermissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DocumentController extends Controller
{
    public function __construct(
        private readonly DocumentStorageService $storage,
        private readonly DocumentWorkflowService $workflow,
        private readonly PermissionService $permissions
    ) {}

    /**
     * Instant PostgreSQL Full-Text Search (tsvector), tag filter, status filter & RBAC enforcement.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Document::query()->with(['currentVersion', 'owner:id,name,email', 'folder:id,name']);

        // Enforce RBAC/ReBAC visibility before applying search filters
        $this->permissions->applyDocumentVisibilityScope($query, $user);

        if ($search = trim((string) $request->query('q', ''))) {
            $query->where(function ($q) use ($search) {
                $q->whereRaw("search_vector @@ websearch_to_tsquery('english', ?)", [$search])
                    ->orWhere('reference_code', 'ILIKE', "%{$search}%");
            })->orderByRaw("ts_rank(search_vector, websearch_to_tsquery('english', ?)) DESC", [$search]);
        } else {
            $query->latest();
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($request->boolean('root_only')) {
            $query->whereNull('folder_id');
        } elseif ($folderId = $request->query('folder_id')) {
            $query->where('folder_id', $folderId);
        }

        if ($tag = $request->query('tag')) {
            $query->whereJsonContains('tags', $tag);
        }

        $paginated = $query->paginate(30);
        $paginated->getCollection()->transform(function (Document $doc) use ($user) {
            $arr = $doc->toArray();
            $arr['can_manage'] = $this->permissions->canManageDocument($user, $doc);
            return $arr;
        });

        return response()->json($paginated);
    }

    /**
     * Recently Viewed documents for the authenticated user (derived from immutable audit_logs).
     */
    public function recent(Request $request): JsonResponse
    {
        $user = $request->user();

        $recentRows = AuditLog::query()
            ->select('auditable_id', DB::raw('MAX(created_at) as last_viewed_at'))
            ->where('actor_id', $user->id)
            ->where('auditable_type', 'document')
            ->groupBy('auditable_id')
            ->orderByDesc('last_viewed_at')
            ->limit(25)
            ->get();

        if ($recentRows->isEmpty()) {
            return response()->json(['data' => []]);
        }

        $viewedAtMap = $recentRows->pluck('last_viewed_at', 'auditable_id');
        $orderedIds = $recentRows->pluck('auditable_id')->all();

        $query = Document::query()
            ->with(['currentVersion', 'owner:id,name,email', 'folder:id,name'])
            ->whereIn('id', $orderedIds);

        $this->permissions->applyDocumentVisibilityScope($query, $user);

        $docs = $query->get()
            ->sortBy(fn (Document $doc) => array_search($doc->id, $orderedIds, true))
            ->take(12)
            ->values()
            ->map(function (Document $doc) use ($user, $viewedAtMap) {
                $arr = $doc->toArray();
                $arr['can_manage'] = $this->permissions->canManageDocument($user, $doc);
                $arr['last_viewed_at'] = $viewedAtMap->get($doc->id);
                return $arr;
            });

        return response()->json(['data' => $docs]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'file' => ['required', 'file', 'max:51200'], // 50MB max
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'folder_id' => ['nullable', 'uuid', 'exists:folders,id'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'metadata' => ['nullable', 'array'],
        ]);

        if (! empty($validated['folder_id'])) {
            $folder = Folder::findOrFail($validated['folder_id']);
            abort_unless($this->permissions->canManageFolder($user, $folder), 403, 'No write access to target folder.');
        }

        $document = $this->storage->storeNewDocument(
            $request->file('file'),
            $user,
            $validated,
            $request->ip(),
            $request->userAgent()
        );

        return response()->json(['data' => $document], 201);
    }

    public function show(Request $request, Document $document): JsonResponse
    {
        $user = $request->user();
        abort_unless($this->permissions->canViewDocument($user, $document), 403);

        $document->load(['currentVersion', 'versions.uploader:id,name', 'owner:id,name,email', 'folder:id,name']);

        AuditLog::create([
            'actor_id' => $user->id,
            'action' => 'document.viewed',
            'auditable_type' => 'document',
            'auditable_id' => $document->id,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'data' => $document,
            'can_manage' => $this->permissions->canManageDocument($user, $document),
        ]);
    }

    public function move(Request $request, Document $document): JsonResponse
    {
        $user = $request->user();
        abort_unless(
            $this->permissions->canManageDocument($user, $document),
            403,
            'You do not have permission to move this document.'
        );

        $validated = $request->validate([
            'folder_id' => ['nullable', 'uuid', 'exists:folders,id'],
        ]);

        $targetFolderId = $validated['folder_id'] ?? null;

        if ($targetFolderId !== null) {
            $targetFolder = Folder::findOrFail($targetFolderId);
            abort_unless(
                $this->permissions->canManageFolder($user, $targetFolder),
                403,
                'You do not have write access to the destination folder.'
            );
        } else {
            abort_unless(
                in_array($user->role, ['admin', 'manager'], true) || $document->owner_id === $user->id,
                403,
                'Only document owners or workspace managers can move documents to the root vault.'
            );
        }

        $oldFolderId = $document->folder_id;
        if ($oldFolderId === $targetFolderId) {
            return response()->json(['data' => $document]);
        }

        $document->update(['folder_id' => $targetFolderId]);
        $document->load('folder:id,name');

        AuditLog::create([
            'actor_id' => $user->id,
            'action' => 'document.moved',
            'auditable_type' => 'document',
            'auditable_id' => $document->id,
            'old_values' => ['folder_id' => $oldFolderId],
            'new_values' => ['folder_id' => $targetFolderId],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => $document]);
    }

    public function uploadVersion(Request $request, Document $document): JsonResponse
    {
        abort_unless($this->permissions->canManageDocument($request->user(), $document), 403);
        abort_if($document->status === 'archived', 422, 'Cannot upload new versions to an archived document.');

        $validated = $request->validate([
            'file' => ['required', 'file', 'max:51200'],
            'change_summary' => ['nullable', 'string', 'max:500'],
        ]);

        $version = $this->storage->storeNewVersion(
            $document,
            $request->file('file'),
            $request->user(),
            $validated['change_summary'] ?? null,
            $request->ip(),
            $request->userAgent()
        );

        return response()->json(['data' => $version], 201);
    }

    public function transitionStatus(Request $request, Document $document): JsonResponse
    {
        abort_unless($this->permissions->canManageDocument($request->user(), $document), 403);

        $validated = $request->validate([
            'status' => ['required', 'string', 'in:draft,pending_approval,approved,archived'],
            'comment' => ['nullable', 'string', 'max:1000'],
        ]);

        $updated = $this->workflow->transitionStatus(
            $document,
            $validated['status'],
            $request->user(),
            $validated['comment'] ?? null,
            $request->ip(),
            $request->userAgent()
        );

        return response()->json(['data' => $updated]);
    }

    public function rollback(Request $request, Document $document, DocumentVersion $version): JsonResponse
    {
        abort_unless($this->permissions->canManageDocument($request->user(), $document), 403);

        $updated = $this->workflow->rollbackToVersion(
            $document,
            $version,
            $request->user(),
            $request->ip(),
            $request->userAgent()
        );

        return response()->json(['data' => $updated]);
    }

    public function presignedUrl(Request $request, Document $document): JsonResponse
    {
        abort_unless($this->permissions->canViewDocument($request->user(), $document), 403);

        $versionId = $request->query('version_id') ?? $document->current_version_id;
        $version = $document->versions()->whereKey($versionId)->firstOrFail();
        $download = filter_var($request->query('download', false), FILTER_VALIDATE_BOOLEAN);

        $url = $this->storage->generatePresignedUrl(
            $version,
            $request->user(),
            $download,
            $request->ip(),
            $request->userAgent()
        );

        return response()->json([
            'url' => $url,
            'expires_in_seconds' => 60,
            'mime_type' => $version->mime_type,
            'filename' => $version->original_filename,
        ]);
    }

    public function auditTrail(Request $request, Document $document): JsonResponse
    {
        abort_unless($this->permissions->canViewDocument($request->user(), $document), 403);

        $logs = AuditLog::where('auditable_type', 'document')
            ->where('auditable_id', $document->id)
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json(['data' => $logs]);
    }
}
