<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Document;
use App\Models\Folder;
use App\Models\ResourcePermission;
use App\Models\User;
use App\Services\PermissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PermissionController extends Controller
{
    public function __construct(private readonly PermissionService $permissions) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'resource_type' => ['required', 'in:folder,document'],
            'resource_id' => ['required', 'uuid'],
        ]);

        if ($validated['resource_type'] === 'document') {
            $doc = Document::findOrFail($validated['resource_id']);
            abort_unless($this->permissions->canViewDocument($user, $doc), 403);
        } else {
            $folder = Folder::findOrFail($validated['resource_id']);
            abort_unless($this->permissions->canViewFolder($user, $folder), 403);
        }

        $grants = ResourcePermission::where('resource_type', $validated['resource_type'])
            ->where('resource_id', $validated['resource_id'])
            ->orderBy('created_at')
            ->get();

        $userIds = $grants->where('grantee_type', 'user')->pluck('grantee_id')->map(fn ($id) => (int) $id);
        $usersById = User::whereIn('id', $userIds)->get(['id', 'name', 'email', 'department'])->keyBy('id');

        $enriched = $grants->map(function (ResourcePermission $grant) use ($usersById) {
            $userMatch = $grant->grantee_type === 'user' ? $usersById->get((int) $grant->grantee_id) : null;
            return [
                'id' => $grant->id,
                'resource_type' => $grant->resource_type,
                'resource_id' => $grant->resource_id,
                'grantee_type' => $grant->grantee_type,
                'grantee_id' => $grant->grantee_id,
                'grantee_label' => $userMatch
                    ? "{$userMatch->name} ({$userMatch->email})"
                    : $grant->grantee_id,
                'grantee_meta' => $userMatch?->department,
                'access_level' => $grant->access_level,
                'created_at' => $grant->created_at,
            ];
        });

        return response()->json(['data' => $enriched]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'resource_type' => ['required', 'in:folder,document'],
            'resource_id' => ['required', 'uuid'],
            'grantee_type' => ['required', 'in:user,department'],
            'grantee_id' => ['required', 'string', 'max:64'],
            'access_level' => ['required', 'in:view,manage'],
        ]);

        if ($validated['resource_type'] === 'document') {
            $doc = Document::findOrFail($validated['resource_id']);
            abort_unless($this->permissions->canManageDocument($user, $doc), 403);
        } else {
            $folder = Folder::findOrFail($validated['resource_id']);
            abort_unless($this->permissions->canManageFolder($user, $folder), 403);
        }

        if ($validated['grantee_type'] === 'user') {
            User::findOrFail((int) $validated['grantee_id']);
        }

        $grant = ResourcePermission::updateOrCreate(
            [
                'resource_type' => $validated['resource_type'],
                'resource_id' => $validated['resource_id'],
                'grantee_type' => $validated['grantee_type'],
                'grantee_id' => (string) $validated['grantee_id'],
            ],
            [
                'access_level' => $validated['access_level'],
                'granted_by' => $user->id,
            ]
        );

        AuditLog::create([
            'actor_id' => $user->id,
            'action' => 'permission.granted',
            'auditable_type' => $validated['resource_type'],
            'auditable_id' => $validated['resource_id'],
            'new_values' => $validated,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json(['data' => $grant], 201);
    }

    public function destroy(Request $request, ResourcePermission $permission): JsonResponse
    {
        $user = $request->user();

        if ($permission->resource_type === 'document') {
            $doc = Document::findOrFail($permission->resource_id);
            abort_unless($this->permissions->canManageDocument($user, $doc), 403);
        } else {
            $folder = Folder::findOrFail($permission->resource_id);
            abort_unless($this->permissions->canManageFolder($user, $folder), 403);
        }

        AuditLog::create([
            'actor_id' => $user->id,
            'action' => 'permission.revoked',
            'auditable_type' => $permission->resource_type,
            'auditable_id' => $permission->resource_id,
            'old_values' => $permission->toArray(),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $permission->delete();

        return response()->json(['message' => 'Permission revoked.']);
    }
}
