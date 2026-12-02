<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Folder;
use App\Services\PermissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FolderController extends Controller
{
    public function __construct(private readonly PermissionService $permissions) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Folder::query()
            ->withCount(['documents', 'children'])
            ->orderBy('name');

        if (! $request->boolean('all')) {
            $parentId = $request->query('parent_id');
            $parentId ? $query->where('parent_id', $parentId) : $query->whereNull('parent_id');
        }

        $visible = $query->get()
            ->filter(fn (Folder $folder) => $this->permissions->canViewFolder($user, $folder))
            ->map(function (Folder $folder) use ($user) {
                $arr = $folder->toArray();
                $arr['can_manage'] = $this->permissions->canManageFolder($user, $folder);
                return $arr;
            })
            ->values();

        return response()->json(['data' => $visible]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'parent_id' => ['nullable', 'uuid', 'exists:folders,id'],
            'department' => ['nullable', 'string', 'max:100'],
        ]);

        if (! empty($validated['parent_id'])) {
            $parent = Folder::findOrFail($validated['parent_id']);
            abort_unless($this->permissions->canManageFolder($user, $parent), 403, 'No write access to parent directory.');
        }

        $folder = Folder::create([
            'name' => $validated['name'],
            'parent_id' => $validated['parent_id'] ?? null,
            'department' => $validated['department'] ?? $user->department,
            'owner_id' => $user->id,
        ]);

        AuditLog::create([
            'actor_id' => $user->id,
            'action' => 'folder.created',
            'auditable_type' => 'folder',
            'auditable_id' => $folder->id,
            'new_values' => $folder->toArray(),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => $folder], 201);
    }

    public function move(Request $request, Folder $folder): JsonResponse
    {
        $user = $request->user();
        abort_unless($this->permissions->canManageFolder($user, $folder), 403, 'You do not have permission to move this folder.');

        $validated = $request->validate([
            'parent_id' => ['nullable', 'uuid', 'exists:folders,id'],
        ]);

        $targetParentId = $validated['parent_id'] ?? null;

        if ($targetParentId === $folder->id) {
            abort(422, 'Cannot move a folder into itself.');
        }

        if ($targetParentId !== null) {
            $targetParent = Folder::findOrFail($targetParentId);
            abort_unless(
                $this->permissions->canManageFolder($user, $targetParent),
                403,
                'You do not have write access to the destination folder.'
            );

            // Prevent cyclic hierarchy (moving a parent into any of its own descendants)
            $cursor = $targetParent;
            while ($cursor && $cursor->parent_id) {
                if ($cursor->parent_id === $folder->id) {
                    abort(422, 'Cannot move a folder into one of its own subfolders.');
                }
                $cursor = Folder::find($cursor->parent_id);
            }
        }

        $oldParentId = $folder->parent_id;
        if ($oldParentId === $targetParentId) {
            return response()->json(['data' => $folder]);
        }

        $folder->update(['parent_id' => $targetParentId]);

        AuditLog::create([
            'actor_id' => $user->id,
            'action' => 'folder.moved',
            'auditable_type' => 'folder',
            'auditable_id' => $folder->id,
            'old_values' => ['parent_id' => $oldParentId],
            'new_values' => ['parent_id' => $targetParentId],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => $folder]);
    }
}
