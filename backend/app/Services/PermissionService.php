<?php

namespace App\Services;

use App\Models\Document;
use App\Models\Folder;
use App\Models\ResourcePermission;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

class PermissionService
{
    private const LEVEL_WEIGHT = [
        'none' => 0,
        'view' => 1,
        'manage' => 2,
    ];

    public function canViewDocument(User $user, Document $document): bool
    {
        return $this->resolveDocumentAccess($user, $document) >= self::LEVEL_WEIGHT['view'];
    }

    public function canManageDocument(User $user, Document $document): bool
    {
        return $this->resolveDocumentAccess($user, $document) >= self::LEVEL_WEIGHT['manage'];
    }

    public function canViewFolder(User $user, Folder $folder): bool
    {
        return $this->resolveFolderAccess($user, $folder) >= self::LEVEL_WEIGHT['view'];
    }

    public function canManageFolder(User $user, Folder $folder): bool
    {
        return $this->resolveFolderAccess($user, $folder) >= self::LEVEL_WEIGHT['manage'];
    }

    public function resolveDocumentAccess(User $user, Document $document): int
    {
        if ($user->isAdmin() || (int) $document->owner_id === (int) $user->id) {
            return self::LEVEL_WEIGHT['manage'];
        }

        // 1. Direct grants on the document itself
        $maxWeight = $this->highestGrantWeight($user, 'document', $document->id);

        // 2. Inherited grants from parent folder chain
        if ($document->folder_id) {
            $folder = $document->relationLoaded('folder')
                ? $document->folder
                : Folder::find($document->folder_id);

            if ($folder) {
                $maxWeight = max($maxWeight, $this->resolveFolderAccess($user, $folder));
            }
        }

        return $maxWeight;
    }

    public function resolveFolderAccess(User $user, Folder $folder): int
    {
        if ($user->isAdmin() || (int) $folder->owner_id === (int) $user->id) {
            return self::LEVEL_WEIGHT['manage'];
        }

        $maxWeight = 0;
        $current = $folder;
        $visited = []; // Guard against circular parent_id references

        while ($current && ! in_array($current->id, $visited, true)) {
            $visited[] = $current->id;
            $maxWeight = max($maxWeight, $this->highestGrantWeight($user, 'folder', $current->id));

            if (! $current->inherit_permissions || ! $current->parent_id) {
                break;
            }

            $current = Folder::find($current->parent_id);
        }

        return $maxWeight;
    }

    /**
     * Filter a Document query so users only retrieve records they own or have explicit/inherited access to.
     */
    public function applyDocumentVisibilityScope(Builder $query, User $user): Builder
    {
        if ($user->isAdmin()) {
            return $query;
        }

        $accessibleFolderIds = $this->getAccessibleFolderIds($user);

        return $query->where(function (Builder $q) use ($user, $accessibleFolderIds) {
            $q->where('owner_id', $user->id)
                ->orWhereExists(function ($sub) use ($user) {
                    $sub->selectRaw('1')
                        ->from('resource_permissions')
                        ->whereColumn('resource_permissions.resource_id', 'documents.id')
                        ->where('resource_permissions.resource_type', 'document')
                        ->where(function ($grantee) use ($user) {
                            $grantee->where(function ($u) use ($user) {
                                $u->where('grantee_type', 'user')
                                    ->where('grantee_id', (string) $user->id);
                            });
                            if ($user->department) {
                                $grantee->orWhere(function ($d) use ($user) {
                                    $d->where('grantee_type', 'department')
                                        ->where('grantee_id', $user->department);
                                });
                            }
                        });
                });

            if (! empty($accessibleFolderIds)) {
                $q->orWhereIn('folder_id', $accessibleFolderIds);
            }
        });
    }

    private function highestGrantWeight(User $user, string $resourceType, string $resourceId): int
    {
        $grants = ResourcePermission::where('resource_type', $resourceType)
            ->where('resource_id', $resourceId)
            ->where(function (Builder $q) use ($user) {
                $q->where(function (Builder $u) use ($user) {
                    $u->where('grantee_type', 'user')
                        ->where('grantee_id', (string) $user->id);
                });
                if ($user->department) {
                    $q->orWhere(function (Builder $d) use ($user) {
                        $d->where('grantee_type', 'department')
                            ->where('grantee_id', $user->department);
                    });
                }
            })
            ->pluck('access_level');

        $max = 0;
        foreach ($grants as $level) {
            $max = max($max, self::LEVEL_WEIGHT[$level] ?? 0);
        }

        return $max;
    }

    private function getAccessibleFolderIds(User $user): array
    {
        $directFolderIds = ResourcePermission::where('resource_type', 'folder')
            ->where(function (Builder $q) use ($user) {
                $q->where(function (Builder $u) use ($user) {
                    $u->where('grantee_type', 'user')
                        ->where('grantee_id', (string) $user->id);
                });
                if ($user->department) {
                    $q->orWhere(function (Builder $d) use ($user) {
                        $d->where('grantee_type', 'department')
                            ->where('grantee_id', $user->department);
                    });
                }
            })
            ->pluck('resource_id')
            ->all();

        $ownedFolderIds = Folder::where('owner_id', $user->id)->pluck('id')->all();
        $seedIds = array_unique(array_merge($directFolderIds, $ownedFolderIds));

        if (empty($seedIds)) {
            return [];
        }

        // Expand downwards to child folders that have inherit_permissions = true
        $allAccessible = $seedIds;
        $frontier = $seedIds;

        while (! empty($frontier)) {
            $children = Folder::whereIn('parent_id', $frontier)
                ->where('inherit_permissions', true)
                ->pluck('id')
                ->all();

            $newIds = array_diff($children, $allAccessible);
            if (empty($newIds)) {
                break;
            }

            $allAccessible = array_merge($allAccessible, $newIds);
            $frontier = $newIds;
        }

        return $allAccessible;
    }
}
