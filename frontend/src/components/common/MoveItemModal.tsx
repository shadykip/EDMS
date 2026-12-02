import React, { useMemo, useState } from 'react';
import { AlertCircle, FolderClosed, FolderInput, HardDrive, X } from 'lucide-react';
import { api, type Folder } from '../../api/client';

export type MoveTarget =
  | { kind: 'document'; id: string; title: string; currentFolderId: string | null }
  | { kind: 'folder'; id: string; title: string; currentParentId: string | null };

interface MoveItemModalProps {
  target: MoveTarget | null;
  folders: Folder[];
  onClose: () => void;
  onMoved: (message: string) => void;
}

export function MoveItemModal({ target, folders, onClose, onMoved }: MoveItemModalProps) {
  const [destinationId, setDestinationId] = useState<string>(
    target
      ? target.kind === 'document'
        ? target.currentFolderId ?? ''
        : target.currentParentId ?? ''
      : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!target) return;
    setError(null);
    setDestinationId(
      target.kind === 'document' ? target.currentFolderId ?? '' : target.currentParentId ?? ''
    );
  }, [target]);

  // Compute excluded folder IDs (when moving a folder, exclude itself and its descendants)
  const blockedFolderIds = useMemo(() => {
    const blocked = new Set<string>();
    if (!target || target.kind !== 'folder') return blocked;
    blocked.add(target.id);
    let added = true;
    while (added) {
      added = false;
      for (const f of folders) {
        if (f.parent_id && blocked.has(f.parent_id) && !blocked.has(f.id)) {
          blocked.add(f.id);
          added = true;
        }
      }
    }
    return blocked;
  }, [target, folders]);

  // Flatten tree with indentation for readable selection
  const hierarchicalChoices = useMemo(() => {
    const byParent = new Map<string | null, Folder[]>();
    const validIds = new Set(folders.map((f) => f.id));
    folders.forEach((f) => {
      const p = f.parent_id && validIds.has(f.parent_id) ? f.parent_id : null;
      const list = byParent.get(p) ?? [];
      list.push(f);
      byParent.set(p, list);
    });

    const result: { folder: Folder; depth: number; disabled: boolean }[] = [];
    function walk(parentId: string | null, depth: number) {
      const children = byParent.get(parentId) ?? [];
      for (const child of children) {
        const disabled = blockedFolderIds.has(child.id) || child.can_manage === false;
        result.push({ folder: child, depth, disabled });
        walk(child.id, depth + 1);
      }
    }
    walk(null, 0);
    return result;
  }, [folders, blockedFolderIds]);

  if (!target) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const dest = destinationId || null;

    try {
      if (target!.kind === 'document') {
        await api.request(`/documents/${target!.id}/move`, {
          method: 'PATCH',
          body: JSON.stringify({ folder_id: dest }),
        });
      } else {
        await api.request(`/folders/${target!.id}/move`, {
          method: 'PATCH',
          body: JSON.stringify({ parent_id: dest }),
        });
      }

      const destName = dest
        ? folders.find((f) => f.id === dest)?.name ?? 'destination folder'
        : 'My Vault (Root)';
      onMoved(`Moved "${target!.title}" to ${destName}`);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[1px] p-4">
      <div className="w-full max-w-md bg-white rounded-xl border border-zinc-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-zinc-900 min-w-0">
            <FolderInput className="w-4 h-4 shrink-0" />
            <span className="truncate">Move “{target.title}”</span>
          </div>
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-zinc-900 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-sm">
          {error && (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1.5">
              Select Destination Directory
            </label>
            <div className="border border-zinc-200 rounded-lg max-h-64 overflow-y-auto divide-y divide-zinc-100">
              <button
                type="button"
                onClick={() => setDestinationId('')}
                className={`w-full px-3 py-2.5 flex items-center gap-2.5 text-left transition ${
                  destinationId === ''
                    ? 'bg-zinc-900 text-white font-medium'
                    : 'hover:bg-zinc-50 text-zinc-800'
                }`}
              >
                <HardDrive className="w-4 h-4 shrink-0 opacity-75" />
                <span>My Vault (Root)</span>
              </button>

              {hierarchicalChoices.map(({ folder, depth, disabled }) => {
                const isSelected = destinationId === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setDestinationId(folder.id)}
                    style={{ paddingLeft: `${12 + depth * 18}px` }}
                    className={`w-full pr-3 py-2 flex items-center justify-between gap-2 text-left transition ${
                      disabled
                        ? 'opacity-45 cursor-not-allowed text-zinc-400 bg-zinc-50/50'
                        : isSelected
                          ? 'bg-zinc-900 text-white font-medium'
                          : 'hover:bg-zinc-50 text-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderClosed className="w-4 h-4 shrink-0 opacity-80" />
                      <span className="truncate">{folder.name}</span>
                    </div>
                    {folder.can_manage === false && (
                      <span className="text-[11px] font-mono shrink-0">Read-only</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 border border-zinc-300 rounded-md text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-3.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white rounded-md font-medium"
            >
              {submitting ? 'Moving...' : 'Move Here'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
