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
        $parentId = $request->query('parent_id');

        $folders = Folder::query()
            ->when($parentId, fn($q) => $q->where('parent_id', $parentId), fn($q) => $q->whereNull('parent_id'))
            ->orderBy('name')
            ->get()
            ->filter(fn(Folder $folder) => $this->permissions->canViewFolder($user, $folder))
            ->values();

        return response()->json(['data' => $folders]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'parent_id' => ['nullable', 'uuid', 'exists:folders,id'],
            'department' => ['nullable', 'string', 'max:100'],
            'inherit_permissions' => ['boolean'],
        ]);

        if (! empty($data['parent_id'])) {
            $parent = Folder::findOrFail($data['parent_id']);
            abort_unless($this->permissions->canManageFolder($user, $parent), 403, 'Cannot create subfolder here.');
        }

        $folder = Folder::create([
            'name' => $data['name'],
            'parent_id' => $data['parent_id'] ?? null,
            'owner_id' => $user->id,
            'department' => $data['department'] ?? $user->department,
            'inherit_permissions' => $data['inherit_permissions'] ?? true,
        ]);

        AuditLog::create([
            'actor_id' => $user->id,
            'action' => 'folder.created',
            'auditable_type' => 'folder',
            'auditable_id' => $folder->id,
            'new_values' => ['name' => $folder->name, 'parent_id' => $folder->parent_id],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => $folder], 201);
    }
}
