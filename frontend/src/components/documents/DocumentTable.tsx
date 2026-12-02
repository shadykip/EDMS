import React, { useState } from 'react';
import {
    Download,
    Eye,
    FolderClosed,
    FolderInput,
    Lock,
} from 'lucide-react';
import { type DmsDocument, type Folder, formatBytes } from '../../api/client';
import { FileTypeIcon } from '../common/FileTypeIcon';
import { StatusBadge } from '../common/StatusBadge';

interface DocumentTableProps {
    folders?: Folder[];
    documents: DmsDocument[];
    loading: boolean;
    viewMode: 'list' | 'grid';
    showLocationColumn?: boolean;
    selectedDocId?: string;
    onOpenFolder: (folderId: string) => void;
    onMoveFolder?: (folder: Folder) => void;
    onFolderAccess?: (folder: Folder) => void;
    onSelect: (docId: string) => void;
    onMoveDocument: (doc: DmsDocument) => void;
    onDropMoveDocument: (docId: string, targetFolderId: string) => void;
    onDownload: (docId: string) => void;
}

export function DocumentTable({
    folders = [],
    documents,
    loading,
    viewMode,
    showLocationColumn = false,
    selectedDocId,
    onOpenFolder,
    onMoveFolder,
    onFolderAccess,
    onSelect,
    onMoveDocument,
    onDropMoveDocument,
    onDownload,
}: DocumentTableProps) {
    const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

    function handleDocDragStart(e: React.DragEvent, doc: DmsDocument) {
        if (doc.can_manage === false) {
            e.preventDefault();
            return;
        }
        e.dataTransfer.setData('application/x-dms-doc', doc.id);
        e.dataTransfer.effectAllowed = 'move';
    }

    return (
        <main className="flex-1 overflow-auto bg-white">
            {folders.length > 0 && (
                <section className="px-4 pt-4 pb-3 border-b border-zinc-200/80 bg-zinc-50/40">
                    <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2.5">
                        Folders ({folders.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                        {folders.map((folder) => {
                            const isDropTarget = dragOverFolderId === folder.id;
                            const totalItems =
                                (folder.children_count ?? 0) + (folder.documents_count ?? 0);
                            return (
                                <div
                                    key={folder.id}
                                    onClick={() => onOpenFolder(folder.id)}
                                    onDragOver={(e) => {
                                        if (!e.dataTransfer.types.includes('application/x-dms-doc')) return;
                                        e.preventDefault();
                                        setDragOverFolderId(folder.id);
                                    }}
                                    onDragLeave={() => setDragOverFolderId(null)}
                                    onDrop={(e) => {
                                        const docId = e.dataTransfer.getData('application/x-dms-doc');
                                        setDragOverFolderId(null);
                                        if (docId) {
                                            e.preventDefault();
                                            onDropMoveDocument(docId, folder.id);
                                        }
                                    }}
                                    className={`group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border cursor-pointer transition ${
                                        isDropTarget
                                            ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400/40'
                                            : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50'
                                    }`}
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <FolderClosed className="w-5 h-5 text-amber-500 fill-amber-500/20 shrink-0" />
                                        <div className="min-w-0">
                                            <div className="text-sm font-medium text-zinc-900 truncate">
                                                {folder.name}
                                            </div>
                                            <div className="text-xs text-zinc-400 truncate">
                                                {totalItems} {totalItems === 1 ? 'item' : 'items'}
                                                {folder.department ? ` · ${folder.department}` : ''}
                                            </div>
                                        </div>
                                    </div>

                                    {folder.can_manage && (
                                        <div
                                            onClick={(e) => e.stopPropagation()}
                                            className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition shrink-0"
                                        >
                                            {onMoveFolder && (
                                                <button
                                                    type="button"
                                                    onClick={() => onMoveFolder(folder)}
                                                    title="Move folder"
                                                    className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-200/70 rounded"
                                                >
                                                    <FolderInput className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            {onFolderAccess && (
                                                <button
                                                    type="button"
                                                    onClick={() => onFolderAccess(folder)}
                                                    title="Folder permissions"
                                                    className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-200/70 rounded"
                                                >
                                                    <Lock className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {viewMode === 'grid' ? (
                <section className="p-4">
                    {folders.length > 0 && (
                        <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2.5">
                            Files ({documents.length})
                        </div>
                    )}
                    {loading ? (
                        <div className="py-12 text-center text-sm text-zinc-400">
                            Querying PostgreSQL index...
                        </div>
                    ) : documents.length === 0 ? (
                        <div className="py-16 text-center">
                            <p className="text-sm font-medium text-zinc-700">No files in this directory</p>
                            <p className="text-xs text-zinc-400 mt-1">
                                Upload a file or move documents here from another folder.
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                            {documents.map((doc) => {
                                const isSelected = selectedDocId === doc.id;
                                return (
                                    <div
                                        key={doc.id}
                                        draggable={doc.can_manage !== false}
                                        onDragStart={(e) => handleDocDragStart(e, doc)}
                                        onClick={() => onSelect(doc.id)}
                                        className={`group rounded-lg border p-3.5 cursor-pointer transition flex flex-col justify-between gap-3 ${
                                            isSelected
                                                ? 'border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900'
                                                : 'border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-xs'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <FileTypeIcon mime={doc.current_version?.mime_type} />
                                                <span className="font-mono text-xs text-zinc-500 truncate">
                                                    {doc.reference_code}
                                                </span>
                                            </div>
                                            <StatusBadge status={doc.status} />
                                        </div>

                                        <div>
                                            <div className="text-sm font-semibold text-zinc-900 line-clamp-2">
                                                {doc.title}
                                            </div>
                                            {doc.folder && (
                                                <div className="mt-1.5 inline-flex items-center gap-1 text-xs text-zinc-500">
                                                    <FolderClosed className="w-3 h-3 text-amber-500" />
                                                    <span className="truncate">{doc.folder.name}</span>
                                                </div>
                                            )}
                                        </div>

                                        <div
                                            onClick={(e) => e.stopPropagation()}
                                            className="pt-2 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-400"
                                        >
                                            <span className="font-mono">
                                                v{doc.current_version?.version_number ?? 1}.0 ·{' '}
                                                {formatBytes(doc.current_version?.file_size)}
                                            </span>
                                            <div className="flex items-center gap-1">
                                                {doc.can_manage && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onMoveDocument(doc)}
                                                        title="Move to folder"
                                                        className="p-1 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded"
                                                    >
                                                        <FolderInput className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => onDownload(doc.id)}
                                                    title="Download"
                                                    className="p-1 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded"
                                                >
                                                    <Download className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            ) : (
                <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-zinc-50/95 backdrop-blur-xs border-b border-zinc-200 text-xs font-medium uppercase tracking-wider text-zinc-500 z-10">
                        <tr>
                            <th className="py-3.5 px-4 w-40">Reference</th>
                            <th className="py-3.5 px-4">Document</th>
                            {showLocationColumn && (
                                <th className="py-3.5 px-4 w-44 hidden md:table-cell">Location</th>
                            )}
                            <th className="py-3.5 px-4 w-32">State</th>
                            <th className="py-3.5 px-4 w-24 hidden sm:table-cell">Revision</th>
                            <th className="py-3.5 px-4 w-28 hidden md:table-cell">Size</th>
                            <th className="py-3.5 px-4 w-40 hidden lg:table-cell">Updated</th>
                            <th className="py-3.5 px-4 w-28 text-right"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-sm">
                        {loading ? (
                            <tr>
                                <td colSpan={showLocationColumn ? 8 : 7} className="py-12 text-center text-zinc-400">
                                    Querying PostgreSQL index...
                                </td>
                            </tr>
                        ) : documents.length === 0 ? (
                            <tr>
                                <td colSpan={showLocationColumn ? 8 : 7} className="py-16 text-center">
                                    <p className="text-sm font-medium text-zinc-700">No documents in this view</p>
                                    <p className="text-xs text-zinc-400 mt-1">
                                        Upload a file, drag documents into folders, or clear active search filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            documents.map((doc) => {
                                const isSelected = selectedDocId === doc.id;
                                return (
                                    <tr
                                        key={doc.id}
                                        draggable={doc.can_manage !== false}
                                        onDragStart={(e) => handleDocDragStart(e, doc)}
                                        onClick={() => onSelect(doc.id)}
                                        className={`group cursor-pointer transition ${
                                            isSelected ? 'bg-zinc-100/90' : 'hover:bg-zinc-50'
                                        }`}
                                    >
                                        <td className="py-3.5 px-4 font-mono text-xs font-medium text-zinc-600 tabular-nums whitespace-nowrap">
                                            {doc.reference_code}
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <FileTypeIcon mime={doc.current_version?.mime_type} />
                                                <div className="min-w-0">
                                                    <div className="font-medium text-zinc-900 truncate group-hover:text-black">
                                                        {doc.title}
                                                    </div>
                                                    {doc.tags?.length > 0 && (
                                                        <div className="flex items-center gap-1 mt-0.5">
                                                            {doc.tags.map((t) => (
                                                                <span
                                                                    key={t}
                                                                    className="text-xs font-mono text-zinc-500 bg-zinc-100 px-1.5 rounded"
                                                                >
                                                                    {t}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        {showLocationColumn && (
                                            <td className="py-3.5 px-4 hidden md:table-cell">
                                                {doc.folder ? (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onOpenFolder(doc.folder!.id);
                                                        }}
                                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-zinc-100 hover:bg-zinc-200/80 text-xs text-zinc-700 max-w-full"
                                                    >
                                                        <FolderClosed className="w-3 h-3 text-amber-500 shrink-0" />
                                                        <span className="truncate">{doc.folder.name}</span>
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-zinc-400">My Vault</span>
                                                )}
                                            </td>
                                        )}
                                        <td className="py-3.5 px-4 whitespace-nowrap">
                                            <StatusBadge status={doc.status} />
                                        </td>
                                        <td className="py-3.5 px-4 font-mono text-xs text-zinc-500 tabular-nums hidden sm:table-cell">
                                            v{doc.current_version?.version_number ?? 1}.0
                                        </td>
                                        <td className="py-3.5 px-4 font-mono text-xs text-zinc-500 tabular-nums hidden md:table-cell">
                                            {formatBytes(doc.current_version?.file_size)}
                                        </td>
                                        <td className="py-3.5 px-4 text-xs text-zinc-500 tabular-nums hidden lg:table-cell">
                                            {new Date(doc.updated_at).toLocaleDateString()}
                                        </td>
                                        <td
                                            className="py-3.5 px-4 text-right whitespace-nowrap"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <div className="inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                                                {doc.can_manage && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onMoveDocument(doc)}
                                                        title="Move to Folder"
                                                        className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded"
                                                    >
                                                        <FolderInput className="w-4 h-4" />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => onSelect(doc.id)}
                                                    title="Inspect & Preview"
                                                    className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => onDownload(doc.id)}
                                                    title="Download Original"
                                                    className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded"
                                                >
                                                    <Download className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            )}
        </main>
    );
}
