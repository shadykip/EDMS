import React, { useEffect, useState } from 'react';
import {
    AlertCircle,
    Check,
    FolderPlus,
    LayoutGrid,
    List,
    Lock,
    SlidersHorizontal,
    X,
} from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, type DmsDocument, type Folder } from '../api/client';
import { AccessControlPanel } from '../components/common/AccessControlPanel';
import { MoveItemModal, type MoveTarget } from '../components/common/MoveItemModal';
import { STATUS_CONFIG } from '../components/common/StatusBadge';
import { DocumentDrawer } from '../components/documents/DocumentDrawer';
import { DocumentTable } from '../components/documents/DocumentTable';
import { UploadModal } from '../components/documents/UploadModal';
import { Sidebar } from '../components/layout/Sidebar';
import { Topbar } from '../components/layout/Topbar';

export function RepositoryPage() {
    const { folderId, docId } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();

    const statusFilter = searchParams.get('status') ?? '';
    const viewFilter = searchParams.get('view') ?? '';
    const [searchQuery, setSearchQuery] = useState(searchParams.get('q') ?? '');
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

    const [documents, setDocuments] = useState<DmsDocument[]>([]);
    const [allFolders, setAllFolders] = useState<Folder[]>([]);
    const [loading, setLoading] = useState(false);
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [showUpload, setShowUpload] = useState(false);
    const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

    // Create Folder Modal State
    const [showFolderModal, setShowFolderModal] = useState(false);
    const [newFolderName, setNewFolderName] = useState('');
    const [newFolderDept, setNewFolderDept] = useState('');
    const [creatingFolder, setCreatingFolder] = useState(false);
    const [folderError, setFolderError] = useState<string | null>(null);

    // Folder Access Modal State (supports active folder or a folder card)
    const [accessFolder, setAccessFolder] = useState<Folder | null>(null);

    // Move Modal State
    const [moveTarget, setMoveTarget] = useState<MoveTarget | null>(null);

    function notify(text: string, isError = false) {
        setToast({ text, isError });
        setTimeout(() => setToast(null), 3500);
    }

    async function loadFolders() {
        const res = await api.request<{ data: Folder[] }>('/folders?all=1');
        setAllFolders(res.data);
    }

    useEffect(() => {
        loadFolders();
    }, [folderId]);

    useEffect(() => {
        fetchDocuments();
    }, [folderId, statusFilter, viewFilter, searchParams]);

    async function fetchDocuments() {
        setLoading(true);
        try {
            if (!folderId && viewFilter === 'recent') {
                const res = await api.request<{ data: DmsDocument[] }>('/documents/recent');
                setDocuments(res.data);
                return;
            }

            const params = new URLSearchParams();
            const q = searchParams.get('q') ?? '';
            if (q.trim()) params.set('q', q.trim());
            if (statusFilter) params.set('status', statusFilter);

            if (folderId) {
                params.set('folder_id', folderId);
            } else if (viewFilter === 'drive' && !q.trim() && !statusFilter) {
                params.set('root_only', '1');
            }

            const res = await api.request<{ data: DmsDocument[] }>(`/documents?${params.toString()}`);
            setDocuments(res.data);
        } finally {
            setLoading(false);
        }
    }

    function handleSearchSubmit() {
        const next = new URLSearchParams(searchParams);
        if (searchQuery.trim()) next.set('q', searchQuery.trim());
        else next.delete('q');
        setSearchParams(next);
    }

    function handleStatusPill(status: string) {
        const next = new URLSearchParams(searchParams);
        next.delete('view');
        if (status) next.set('status', status);
        else next.delete('status');
        setSearchParams(next);
    }

    async function submitCreateFolder(e: React.FormEvent) {
        e.preventDefault();
        if (!newFolderName.trim()) return;
        setFolderError(null);
        setCreatingFolder(true);
        try {
            await api.request('/folders', {
                method: 'POST',
                body: JSON.stringify({
                    name: newFolderName.trim(),
                    parent_id: folderId ?? null,
                    department: newFolderDept.trim() || null,
                }),
            });
            notify(`Created directory "${newFolderName.trim()}"`);
            setNewFolderName('');
            setNewFolderDept('');
            setShowFolderModal(false);
            await loadFolders();
        } catch (err: any) {
            setFolderError(err.message);
        } finally {
            setCreatingFolder(false);
        }
    }

    async function handleDropMoveDocument(targetDocId: string, targetFolderId: string | null) {
        try {
            await api.request(`/documents/${targetDocId}/move`, {
                method: 'PATCH',
                body: JSON.stringify({ folder_id: targetFolderId }),
            });
            const destName = targetFolderId
                ? allFolders.find((f) => f.id === targetFolderId)?.name ?? 'folder'
                : 'My Vault (Root)';
            notify(`Moved document to ${destName}`);
            await Promise.all([fetchDocuments(), loadFolders()]);
        } catch (err: any) {
            notify(err.message, true);
        }
    }

    async function handleDownload(targetDocId: string) {
        const res = await api.request<{ url: string }>(
            `/documents/${targetDocId}/presigned-url?download=true`
        );
        window.open(res.url, '_blank', 'noopener,noreferrer');
    }

    const activeFolder = allFolders.find((f) => f.id === folderId);
    const folderBreadcrumbs: Folder[] = [];
    {
        const byId = new Map(allFolders.map((f) => [f.id, f]));
        let curr = activeFolder;
        while (curr) {
            folderBreadcrumbs.unshift(curr);
            curr = curr.parent_id ? byId.get(curr.parent_id) : undefined;
        }
    }

    // Folders displayed as Drive cards in the main pane
    const childFolders = folderId
        ? allFolders.filter((f) => f.parent_id === folderId)
        : viewFilter === 'drive' && !statusFilter && !(searchParams.get('q') ?? '').trim()
          ? allFolders.filter((f) => !f.parent_id || !allFolders.some((p) => p.id === f.parent_id))
          : [];

    const basePath = folderId ? `/folders/${folderId}` : '/documents';
    const querySuffix = searchParams.toString() ? `?${searchParams.toString()}` : '';

    return (
        <div className="h-full flex bg-zinc-50 overflow-hidden">
            {toast && (
                <div
                    className={`fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-md shadow-lg text-sm flex items-center gap-2 border ${
                        toast.isError
                            ? 'bg-red-950 text-red-100 border-red-800'
                            : 'bg-zinc-900 text-white border-zinc-700'
                    }`}
                >
                    {toast.isError ? (
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span>{toast.text}</span>
                </div>
            )}

            <Sidebar
                folders={allFolders}
                mobileOpen={mobileNavOpen}
                onCloseMobile={() => setMobileNavOpen(false)}
                onCreateFolder={() => {
                    setFolderError(null);
                    setShowFolderModal(true);
                }}
                onDropMoveDocument={handleDropMoveDocument}
            />

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <Topbar
                    activeFolder={activeFolder}
                    folderBreadcrumbs={folderBreadcrumbs}
                    statusFilter={
                        viewFilter === 'recent'
                            ? 'recently_viewed'
                            : viewFilter === 'drive'
                              ? 'my_vault'
                              : statusFilter
                    }
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    onSearchSubmit={handleSearchSubmit}
                    onOpenMobileNav={() => setMobileNavOpen(true)}
                    onOpenUpload={() => setShowUpload(true)}
                    onOpenFolderAccess={
                        activeFolder && activeFolder.can_manage !== false
                            ? () => setAccessFolder(activeFolder)
                            : undefined
                    }
                />

                <div className="bg-white border-b border-zinc-200 px-4 py-2 flex items-center justify-between gap-4 text-sm shrink-0">
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                        <SlidersHorizontal className="w-4 h-4 text-zinc-400 mr-1 shrink-0" />
                        {(['', 'draft', 'pending_approval', 'approved', 'archived'] as const).map((st) => (
                            <button
                                key={st || 'all'}
                                onClick={() => handleStatusPill(st)}
                                className={`px-2.5 py-1 rounded-md text-sm transition whitespace-nowrap ${
                                    !viewFilter && statusFilter === st
                                        ? 'bg-zinc-900 text-white font-medium'
                                        : 'text-zinc-600 hover:bg-zinc-100'
                                }`}
                            >
                                {st ? STATUS_CONFIG[st].label : 'All'}
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm text-zinc-400 font-mono tabular-nums">
                            {documents.length} {documents.length === 1 ? 'record' : 'records'}
                        </span>
                        <div className="inline-flex rounded-md border border-zinc-200 p-0.5 bg-zinc-50">
                            <button
                                type="button"
                                onClick={() => setViewMode('list')}
                                title="List view"
                                className={`p-1 rounded ${
                                    viewMode === 'list'
                                        ? 'bg-white text-zinc-900 shadow-2xs'
                                        : 'text-zinc-400 hover:text-zinc-700'
                                }`}
                            >
                                <List className="w-3.5 h-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('grid')}
                                title="Grid view"
                                className={`p-1 rounded ${
                                    viewMode === 'grid'
                                        ? 'bg-white text-zinc-900 shadow-2xs'
                                        : 'text-zinc-400 hover:text-zinc-700'
                                }`}
                            >
                                <LayoutGrid className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>
                </div>

                <DocumentTable
                    folders={childFolders}
                    documents={documents}
                    loading={loading}
                    viewMode={viewMode}
                    showLocationColumn={!folderId}
                    selectedDocId={docId}
                    onOpenFolder={(targetId) => navigate(`/folders/${targetId}`)}
                    onMoveFolder={(f) =>
                        setMoveTarget({
                            kind: 'folder',
                            id: f.id,
                            title: f.name,
                            currentParentId: f.parent_id,
                        })
                    }
                    onFolderAccess={(f) => setAccessFolder(f)}
                    onSelect={(id) => navigate(`/documents/${id}${querySuffix}`)}
                    onMoveDocument={(d) =>
                        setMoveTarget({
                            kind: 'document',
                            id: d.id,
                            title: d.title,
                            currentFolderId: d.folder_id,
                        })
                    }
                    onDropMoveDocument={(targetDocId, targetFolderId) =>
                        handleDropMoveDocument(targetDocId, targetFolderId)
                    }
                    onDownload={handleDownload}
                />
            </div>

            <DocumentDrawer
                documentId={docId ?? null}
                onClose={() => navigate(`${basePath}${querySuffix}`)}
                onMutated={(msg) => {
                    notify(msg);
                    fetchDocuments();
                    loadFolders();
                }}
                onRequestMove={(d) =>
                    setMoveTarget({
                        kind: 'document',
                        id: d.id,
                        title: d.title,
                        currentFolderId: d.folder_id,
                    })
                }
            />

            <UploadModal
                open={showUpload}
                folderId={folderId}
                onClose={() => setShowUpload(false)}
                onUploaded={(doc) => {
                    notify(`Registered ${doc.reference_code}`);
                    fetchDocuments();
                    loadFolders();
                }}
            />

            <MoveItemModal
                target={moveTarget}
                folders={allFolders}
                onClose={() => setMoveTarget(null)}
                onMoved={(msg) => {
                    notify(msg);
                    fetchDocuments();
                    loadFolders();
                }}
            />

            {showFolderModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[1px] p-4">
                    <div className="w-full max-w-md bg-white rounded-xl border border-zinc-200 shadow-2xl overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
                            <div className="flex items-center gap-2 font-semibold text-zinc-900">
                                <FolderPlus className="w-4 h-4" />
                                <span>
                                    {activeFolder
                                        ? `New Subfolder in ${activeFolder.name}`
                                        : 'New Folder in My Vault'}
                                </span>
                            </div>
                            <button
                                onClick={() => setShowFolderModal(false)}
                                className="p-1 text-zinc-400 hover:text-zinc-900 rounded"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={submitCreateFolder} className="p-5 space-y-4 text-sm">
                            {folderError && (
                                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700">
                                    {folderError}
                                </div>
                            )}
                            <div>
                                <label className="block text-xs font-medium text-zinc-600 mb-1">
                                    Folder Name
                                </label>
                                <input
                                    type="text"
                                    autoFocus
                                    required
                                    value={newFolderName}
                                    onChange={(e) => setNewFolderName(e.target.value)}
                                    placeholder="e.g. Executed Contracts"
                                    className="w-full h-9 rounded-md border border-zinc-300 px-3 text-zinc-900"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-zinc-600 mb-1">
                                    Owning Department (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={newFolderDept}
                                    onChange={(e) => setNewFolderDept(e.target.value)}
                                    placeholder="e.g. Legal"
                                    className="w-full h-9 rounded-md border border-zinc-300 px-3 text-zinc-900"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowFolderModal(false)}
                                    className="h-9 px-3 border border-zinc-300 rounded-md text-zinc-700 hover:bg-zinc-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={creatingFolder}
                                    className="h-9 px-3.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white rounded-md font-medium"
                                >
                                    {creatingFolder ? 'Creating...' : 'Create Folder'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {accessFolder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[1px] p-4">
                    <div className="w-full max-w-lg bg-white rounded-xl border border-zinc-200 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
                        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
                            <div className="flex items-center gap-2 font-semibold text-zinc-900">
                                <Lock className="w-4 h-4" />
                                <span>Directory Access — {accessFolder.name}</span>
                            </div>
                            <button
                                onClick={() => setAccessFolder(null)}
                                className="p-1 text-zinc-400 hover:text-zinc-900 rounded"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="p-5 overflow-y-auto">
                            <p className="text-xs text-zinc-500 mb-4">
                                Permissions granted on this folder automatically cascade to all child subfolders and documents inside it.
                            </p>
                            <AccessControlPanel
                                resourceType="folder"
                                resourceId={accessFolder.id}
                                canManage={accessFolder.can_manage !== false}
                                onChanged={(msg) => notify(msg)}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
