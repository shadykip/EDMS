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
        $query = Folder::query()->orderBy('name');

        if (! $request->boolean('all')) {
            $parentId = $request->query('parent_id');
            $parentId ? $query->where('parent_id', $parentId) : $query->whereNull('parent_id');
        }

        $visible = $query->get()->filter(fn (Folder $folder) => $this->permissions->canViewFolder($user, $folder))->values();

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
            'created_by' => $user->id,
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
}
