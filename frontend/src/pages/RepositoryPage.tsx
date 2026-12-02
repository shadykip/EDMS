import { useEffect, useState } from 'react';
import { Check, SlidersHorizontal } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, type DmsDocument, type Folder } from '../api/client';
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
    const [loading, setLoading] = useState(false);
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [showUpload, setShowUpload] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    function notify(msg: string) {
        setToast(msg);
        setTimeout(() => setToast(null), 3200);
    }

    useEffect(() => {
        const query = folderId ? `?parent_id=${folderId}` : '';
        api.request<{ data: Folder[] }>(`/folders${query}`).then((res) => setFolders(res.data));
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

    async function handleCreateFolder() {
        const name = prompt('Folder name:');
        if (!name?.trim()) return;
        await api.request('/folders', {
            method: 'POST',
            body: JSON.stringify({ name: name.trim(), parent_id: folderId ?? null }),
        });
        notify(`Created folder "${name.trim()}"`);
        const query = folderId ? `?parent_id=${folderId}` : '';
        const res = await api.request<{ data: Folder[] }>(`/folders${query}`);
        setFolders(res.data);
    }

    async function handleDownload(targetDocId: string) {
        const res = await api.request<{ url: string }>(
            `/documents/${targetDocId}/presigned-url?download=true`
        );
        window.open(res.url, '_blank', 'noopener,noreferrer');
    }

    const basePath = folderId ? `/folders/${folderId}` : '/documents';
    const querySuffix = searchParams.toString() ? `?${searchParams.toString()}` : '';

    return (
        <div className="h-full flex bg-zinc-50 overflow-hidden">
            {toast && (
                <div className="fixed bottom-4 right-4 z-50 bg-zinc-900 text-white border border-zinc-700 px-3.5 py-2 rounded-md shadow-lg text-xs flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{toast}</span>
                </div>
            )}

            <Sidebar
                folders={folders}
                mobileOpen={mobileNavOpen}
                onCloseMobile={() => setMobileNavOpen(false)}
                onCreateFolder={handleCreateFolder}
            />

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <Topbar
                    activeFolder={folders.find((f) => f.id === folderId)}
                    statusFilter={statusFilter}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    onSearchSubmit={handleSearchSubmit}
                    onOpenMobileNav={() => setMobileNavOpen(true)}
                    onOpenUpload={() => setShowUpload(true)}
                />

                <div className="bg-white border-b border-zinc-200 px-4 py-2 flex items-center justify-between gap-4 text-xs shrink-0">
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400 mr-1 shrink-0" />
                        {(['', 'draft', 'pending_approval', 'approved', 'archived'] as const).map((st) => (
                            <button
                                key={st || 'all'}
                                onClick={() => handleStatusPill(st)}
                                className={`px-2.5 py-1 rounded-md text-xs transition whitespace-nowrap ${statusFilter === st
                                    ? 'bg-zinc-900 text-white font-medium'
                                    : 'text-zinc-600 hover:bg-zinc-100'
                                    }`}
                            >
                                {st ? STATUS_CONFIG[st].label : 'All'}
                            </button>
                        ))}
                    </div>
                    <span className="text-[11px] text-zinc-400 font-mono tabular-nums shrink-0">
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
        </div>
    );
}