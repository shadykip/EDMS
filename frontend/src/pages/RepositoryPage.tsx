import React, { useEffect, useState } from 'react';
import { Check, FolderPlus, Lock, SlidersHorizontal, X } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, type DmsDocument, type Folder } from '../api/client';
import { AccessControlPanel } from '../components/common/AccessControlPanel';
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
    const [searchQuery, setSearchQuery] = useState(searchParams.get('q') ?? '');

    const [documents, setDocuments] = useState<DmsDocument[]>([]);
    const [folders, setFolders] = useState<Folder[]>([]);
    const [allFolders, setAllFolders] = useState<Folder[]>([]);
    const [loading, setLoading] = useState(false);
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [showUpload, setShowUpload] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    // Create Folder Modal State
    const [showFolderModal, setShowFolderModal] = useState(false);
    const [newFolderName, setNewFolderName] = useState('');
    const [newFolderDept, setNewFolderDept] = useState('');
    const [creatingFolder, setCreatingFolder] = useState(false);
    const [folderError, setFolderError] = useState<string | null>(null);

    // Folder Access Modal State
    const [showFolderAccess, setShowFolderAccess] = useState(false);

    function notify(msg: string) {
        setToast(msg);
        setTimeout(() => setToast(null), 3200);
    }

    async function loadFolders() {
        const query = folderId ? `?parent_id=${folderId}` : '';
        const [childRes, rootRes] = await Promise.all([
            api.request<{ data: Folder[] }>(`/folders${query}`),
            api.request<{ data: Folder[] }>('/folders'),
        ]);
        setFolders(childRes.data);
        setAllFolders((prev) => {
            const map = new Map<string, Folder>();
            [...prev, ...rootRes.data, ...childRes.data].forEach((f) => map.set(f.id, f));
            return Array.from(map.values());
        });
    }

    useEffect(() => {
        loadFolders();
    }, [folderId]);

    useEffect(() => {
        fetchDocuments();
    }, [folderId, statusFilter, searchParams]);

    async function fetchDocuments() {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            const q = searchParams.get('q') ?? '';
            if (q.trim()) params.set('q', q.trim());
            if (statusFilter) params.set('status', statusFilter);
            if (folderId) params.set('folder_id', folderId);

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

    async function handleDownload(targetDocId: string) {
        const res = await api.request<{ url: string }>(
            `/documents/${targetDocId}/presigned-url?download=true`
        );
        window.open(res.url, '_blank', 'noopener,noreferrer');
    }

    const activeFolder = allFolders.find((f) => f.id === folderId);
    const basePath = folderId ? `/folders/${folderId}` : '/documents';
    const querySuffix = searchParams.toString() ? `?${searchParams.toString()}` : '';

    return (
        <div className="h-full flex bg-zinc-50 overflow-hidden">
            {toast && (
                <div className="fixed bottom-4 right-4 z-50 bg-zinc-900 text-white border border-zinc-700 px-3.5 py-2 rounded-md shadow-lg text-sm flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>{toast}</span>
                </div>
            )}

            <Sidebar
                folders={folders}
                mobileOpen={mobileNavOpen}
                onCloseMobile={() => setMobileNavOpen(false)}
                onCreateFolder={() => {
                    setFolderError(null);
                    setShowFolderModal(true);
                }}
            />

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <Topbar
                    activeFolder={activeFolder}
                    statusFilter={statusFilter}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    onSearchSubmit={handleSearchSubmit}
                    onOpenMobileNav={() => setMobileNavOpen(true)}
                    onOpenUpload={() => setShowUpload(true)}
                    onOpenFolderAccess={activeFolder ? () => setShowFolderAccess(true) : undefined}
                />

                <div className="bg-white border-b border-zinc-200 px-4 py-2 flex items-center justify-between gap-4 text-sm shrink-0">
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                        <SlidersHorizontal className="w-4 h-4 text-zinc-400 mr-1 shrink-0" />
                        {(['', 'draft', 'pending_approval', 'approved', 'archived'] as const).map((st) => (
                            <button
                                key={st || 'all'}
                                onClick={() => handleStatusPill(st)}
                                className={`px-2.5 py-1 rounded-md text-sm transition whitespace-nowrap ${
                                    statusFilter === st
                                        ? 'bg-zinc-900 text-white font-medium'
                                        : 'text-zinc-600 hover:bg-zinc-100'
                                }`}
                            >
                                {st ? STATUS_CONFIG[st].label : 'All'}
                            </button>
                        ))}
                    </div>
                    <span className="text-sm text-zinc-400 font-mono tabular-nums shrink-0">
                        {documents.length} {documents.length === 1 ? 'record' : 'records'}
                    </span>
                </div>

                <DocumentTable
                    documents={documents}
                    loading={loading}
                    selectedDocId={docId}
                    onSelect={(id) => navigate(`/documents/${id}${querySuffix}`)}
                    onDownload={handleDownload}
                />
            </div>

            <DocumentDrawer
                documentId={docId ?? null}
                onClose={() => navigate(`${basePath}${querySuffix}`)}
                onMutated={(msg) => {
                    notify(msg);
                    fetchDocuments();
                }}
            />

            <UploadModal
                open={showUpload}
                folderId={folderId}
                onClose={() => setShowUpload(false)}
                onUploaded={(doc) => {
                    notify(`Registered ${doc.reference_code}`);
                    fetchDocuments();
                }}
            />

            {showFolderModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[1px] p-4">
                    <div className="w-full max-w-md bg-white rounded-xl border border-zinc-200 shadow-2xl overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
                            <div className="flex items-center gap-2 font-semibold text-zinc-900">
                                <FolderPlus className="w-4 h-4" />
                                <span>{activeFolder ? `New Subdirectory in ${activeFolder.name}` : 'New Root Directory'}</span>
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
                                    Directory Name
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
                                    {creatingFolder ? 'Creating...' : 'Create Directory'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showFolderAccess && activeFolder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[1px] p-4">
                    <div className="w-full max-w-lg bg-white rounded-xl border border-zinc-200 shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
                        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
                            <div className="flex items-center gap-2 font-semibold text-zinc-900">
                                <Lock className="w-4 h-4" />
                                <span>Directory Access — {activeFolder.name}</span>
                            </div>
                            <button
                                onClick={() => setShowFolderAccess(false)}
                                className="p-1 text-zinc-400 hover:text-zinc-900 rounded"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="p-5 overflow-y-auto">
                            <p className="text-xs text-zinc-500 mb-4">
                                Permissions granted on this directory automatically cascade to all child subdirectories and documents inside it.
                            </p>
                            <AccessControlPanel
                                resourceType="folder"
                                resourceId={activeFolder.id}
                                canManage={true}
                                onChanged={(msg) => notify(msg)}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
