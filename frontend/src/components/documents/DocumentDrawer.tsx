import React, { useEffect, useState } from 'react';
import {
    AlertCircle,
    Archive,
    ArrowUpRight,
    CheckCircle2,
    Clock,
    Download,
    Eye,
    FileUp,
    FolderClosed,
    FolderInput,
    GitBranch,
    History,
    Lock,
    RotateCcw,
    Upload,
    X,
} from 'lucide-react';
import { api, type AuditEntry, type DmsDocument, formatBytes } from '../../api/client';
import { AccessControlPanel } from '../common/AccessControlPanel';
import { FileTypeIcon } from '../common/FileTypeIcon';
import { STATUS_CONFIG, StatusBadge } from '../common/StatusBadge';

interface DocumentDrawerProps {
    documentId: string | null;
    onClose: () => void;
    onMutated: (message: string) => void;
    onRequestMove?: (doc: DmsDocument) => void;
}

export function DocumentDrawer({ documentId, onClose, onMutated, onRequestMove }: DocumentDrawerProps) {
    const [doc, setDoc] = useState<DmsDocument | null>(null);
    const [canManage, setCanManage] = useState(false);
    const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [previewMime, setPreviewMime] = useState('');
    const [tab, setTab] = useState<'preview' | 'versions' | 'access' | 'audit'>('preview');
    const [actionError, setActionError] = useState<string | null>(null);

    // Inline Reject Panel State
    const [showRejectBox, setShowRejectBox] = useState(false);
    const [rejectReason, setRejectReason] = useState('');
    const [transitioning, setTransitioning] = useState(false);

    // Inline Revision Upload State
    const [showRevisionForm, setShowRevisionForm] = useState(false);
    const [revisionFile, setRevisionFile] = useState<File | null>(null);
    const [revisionSummary, setRevisionSummary] = useState('');
    const [uploadingRevision, setUploadingRevision] = useState(false);

    // Inline Rollback Confirmation State
    const [confirmRollbackId, setConfirmRollbackId] = useState<string | null>(null);
    const [rollingBack, setRollingBack] = useState(false);

    useEffect(() => {
        if (!documentId) {
            setDoc(null);
            return;
        }
        setActionError(null);
        setShowRejectBox(false);
        setShowRevisionForm(false);
        setConfirmRollbackId(null);
        loadDetails(documentId);
    }, [documentId]);

    async function loadDetails(id: string) {
        setPreviewUrl(null);
        const [detailRes, presigned, logs] = await Promise.all([
            api.request<{ data: DmsDocument; can_manage: boolean }>(`/documents/${id}`),
            api.request<{ url: string; mime_type: string }>(`/documents/${id}/presigned-url`),
            api.request<{ data: AuditEntry[] }>(`/documents/${id}/audit-logs`),
        ]);
        setDoc(detailRes.data);
        setCanManage(detailRes.can_manage);
        setPreviewUrl(presigned.url);
        setPreviewMime(presigned.mime_type);
        setAuditLogs(logs.data);
    }

    if (!documentId || !doc) return null;

    async function triggerDownload() {
        const res = await api.request<{ url: string }>(`/documents/${doc!.id}/presigned-url?download=true`);
        window.open(res.url, '_blank', 'noopener,noreferrer');
    }

    async function changeStatus(status: DmsDocument['status'], comment?: string) {
        setActionError(null);
        setTransitioning(true);
        try {
            await api.request(`/documents/${doc!.id}/status`, {
                method: 'POST',
                body: JSON.stringify({ status, comment: comment?.trim() || undefined }),
            });
            setShowRejectBox(false);
            setRejectReason('');
            onMutated(
                status === 'draft' && comment
                    ? 'Returned to Draft with rejection note'
                    : `Status updated to ${STATUS_CONFIG[status].label}`
            );
            await loadDetails(doc!.id);
        } catch (err: any) {
            setActionError(err.message);
        } finally {
            setTransitioning(false);
        }
    }

    async function submitRevision(e: React.FormEvent) {
        e.preventDefault();
        if (!revisionFile) {
            setActionError('Please choose a file to upload.');
            return;
        }
        setActionError(null);
        setUploadingRevision(true);
        const form = new FormData();
        form.append('file', revisionFile);
        form.append('change_summary', revisionSummary.trim() || 'Uploaded new revision');
        try {
            await api.request(`/documents/${doc!.id}/versions`, { method: 'POST', body: form });
            setRevisionFile(null);
            setRevisionSummary('');
            setShowRevisionForm(false);
            onMutated('New revision committed');
            await loadDetails(doc!.id);
        } catch (err: any) {
            setActionError(err.message);
        } finally {
            setUploadingRevision(false);
        }
    }

    async function confirmRollback(versionId: string) {
        setActionError(null);
        setRollingBack(true);
        try {
            await api.request(`/documents/${doc!.id}/rollback/${versionId}`, { method: 'POST' });
            setConfirmRollbackId(null);
            onMutated('Rolled back active version');
            await loadDetails(doc!.id);
        } catch (err: any) {
            setActionError(err.message);
        } finally {
            setRollingBack(false);
        }
    }

    return (
        <div className="fixed inset-0 z-40 flex justify-end bg-zinc-950/35 backdrop-blur-[1px]">
            <div className="w-full max-w-4xl bg-white h-full border-l border-zinc-200 shadow-2xl flex flex-col">
                <div className="px-5 py-3.5 border-b border-zinc-200 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-medium text-zinc-500">
                                {doc.reference_code}
                            </span>
                            <StatusBadge status={doc.status} />
                            {doc.folder && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-100 text-zinc-600 text-xs font-medium">
                                    <FolderClosed className="w-3 h-3 text-zinc-400" />
                                    {doc.folder.name}
                                </span>
                            )}
                        </div>
                        <h2 className="text-base font-semibold text-zinc-900 mt-1 truncate">{doc.title}</h2>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {canManage && doc.status === 'draft' && (
                            <button
                                disabled={transitioning}
                                onClick={() => changeStatus('pending_approval')}
                                className="h-8 px-3 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white rounded text-sm font-medium inline-flex items-center gap-1.5"
                            >
                                <Clock className="w-3.5 h-3.5" /> Request Approval
                            </button>
                        )}
                        {canManage && doc.status === 'pending_approval' && (
                            <>
                                <button
                                    disabled={transitioning}
                                    onClick={() => changeStatus('approved')}
                                    className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded text-sm font-medium inline-flex items-center gap-1.5"
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                                </button>
                                <button
                                    disabled={transitioning}
                                    onClick={() => {
                                        setShowRejectBox((prev) => !prev);
                                        setActionError(null);
                                    }}
                                    className="h-8 px-3 border border-zinc-300 hover:bg-zinc-50 text-zinc-700 rounded text-sm font-medium"
                                >
                                    Reject
                                </button>
                            </>
                        )}
                        {canManage && doc.status === 'approved' && (
                            <button
                                disabled={transitioning}
                                onClick={() => changeStatus('archived')}
                                className="h-8 px-3 border border-zinc-300 hover:bg-zinc-50 text-zinc-700 rounded text-sm font-medium inline-flex items-center gap-1.5"
                            >
                                <Archive className="w-3.5 h-3.5" /> Archive
                            </button>
                        )}
                        {canManage && onRequestMove && (
                            <button
                                onClick={() => onRequestMove(doc)}
                                title="Move to folder"
                                className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded"
                            >
                                <FolderInput className="w-4 h-4" />
                            </button>
                        )}
                        <button
                            onClick={triggerDownload}
                            title="Download file"
                            className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded"
                        >
                            <Download className="w-4 h-4" />
                        </button>
                        <button
                            onClick={onClose}
                            className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {showRejectBox && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!rejectReason.trim()) {
                                setActionError('Please enter a rejection reason before returning to Draft.');
                                return;
                            }
                            changeStatus('draft', rejectReason);
                        }}
                        className="px-5 py-3 bg-amber-50/90 border-b border-amber-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 text-sm"
                    >
                        <input
                            type="text"
                            autoFocus
                            required
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Rejection reason (recorded in immutable audit trail)..."
                            className="flex-1 h-9 rounded-md border border-amber-300 bg-white px-3 text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-amber-500"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="submit"
                                disabled={transitioning}
                                className="h-9 px-3 bg-amber-700 hover:bg-amber-800 text-white rounded-md font-medium"
                            >
                                Return to Draft
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowRejectBox(false);
                                    setRejectReason('');
                                }}
                                className="h-9 px-2.5 text-zinc-600 hover:text-zinc-900"
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                )}

                {actionError && (
                    <div className="px-5 py-2.5 bg-red-50 border-b border-red-200 text-red-700 text-sm flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{actionError}</span>
                        </div>
                        <button onClick={() => setActionError(null)} className="text-red-500 hover:text-red-800">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                )}

                <div className="px-5 border-b border-zinc-200 flex items-center gap-5 text-sm bg-zinc-50/70">
                    {[
                        { id: 'preview', label: 'Preview', icon: Eye },
                        { id: 'versions', label: `Versions (${doc.versions?.length ?? 1})`, icon: GitBranch },
                        { id: 'access', label: 'Access Control', icon: Lock },
                        { id: 'audit', label: 'Audit Log', icon: History },
                    ].map((t) => {
                        const Icon = t.icon;
                        return (
                            <button
                                key={t.id}
                                onClick={() => {
                                    setTab(t.id as any);
                                    setActionError(null);
                                }}
                                className={`py-2.5 inline-flex items-center gap-1.5 border-b-2 font-medium transition ${
                                    tab === t.id
                                        ? 'border-zinc-900 text-zinc-900'
                                        : 'border-transparent text-zinc-500 hover:text-zinc-800'
                                }`}
                            >
                                <Icon className="w-4 h-4" />
                                <span>{t.label}</span>
                            </button>
                        );
                    })}
                </div>

                <div className="flex-1 overflow-y-auto p-5">
                    {tab === 'preview' && (
                        <div className="h-full flex flex-col">
                            {!previewUrl ? (
                                <div className="flex-1 flex items-center justify-center text-sm text-zinc-400">
                                    Signing short-lived MinIO URL...
                                </div>
                            ) : previewMime.startsWith('image/') ? (
                                <div className="flex-1 flex items-center justify-center bg-zinc-100/70 rounded-lg border border-zinc-200 p-4">
                                    <img
                                        src={previewUrl}
                                        alt={doc.title}
                                        className="max-h-full max-w-full object-contain rounded shadow-xs"
                                    />
                                </div>
                            ) : previewMime === 'application/pdf' || previewMime.startsWith('text/') ? (
                                <iframe
                                    src={previewUrl}
                                    title="Document Preview"
                                    className="w-full flex-1 rounded-lg border border-zinc-200 bg-white"
                                />
                            ) : (
                                <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-zinc-300 rounded-lg p-8 text-center">
                                    <FileTypeIcon mime={previewMime} />
                                    <p className="text-sm font-medium text-zinc-800 mt-3">
                                        Inline browser preview unavailable for {previewMime}
                                    </p>
                                    <button
                                        onClick={triggerDownload}
                                        className="mt-3 h-9 px-3 bg-zinc-900 text-white rounded text-sm font-medium inline-flex items-center gap-1.5"
                                    >
                                        <ArrowUpRight className="w-4 h-4" /> Download Original File
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {tab === 'versions' && (
                        <div className="space-y-4">
                            {canManage && doc.status !== 'archived' && (
                                <div className="p-4 rounded-lg border border-zinc-200 bg-zinc-50 space-y-3">
                                    <div className="flex items-center justify-between gap-4">
                                        <div>
                                            <p className="text-sm font-semibold text-zinc-900">Commit New Revision</p>
                                            <p className="text-sm text-zinc-500">
                                                Appends an immutable version and returns state to Draft.
                                            </p>
                                        </div>
                                        {!showRevisionForm && (
                                            <button
                                                type="button"
                                                onClick={() => setShowRevisionForm(true)}
                                                className="h-9 px-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded text-sm font-medium inline-flex items-center gap-1.5 shrink-0"
                                            >
                                                <Upload className="w-4 h-4" />
                                                <span>Upload Revision</span>
                                            </button>
                                        )}
                                    </div>

                                    {showRevisionForm && (
                                        <form onSubmit={submitRevision} className="pt-3 border-t border-zinc-200 space-y-3 text-sm">
                                            <div>
                                                <label className="block text-xs font-medium text-zinc-600 mb-1">
                                                    Select Revised File (Max 50 MB)
                                                </label>
                                                <label className="flex items-center justify-between gap-2 h-10 px-3 rounded-md border border-dashed border-zinc-300 bg-white hover:border-zinc-400 cursor-pointer">
                                                    <span className="truncate text-zinc-700">
                                                        {revisionFile ? revisionFile.name : 'Choose PDF, DOCX, XLSX, PNG, or TXT...'}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 shrink-0">
                                                        <FileUp className="w-3.5 h-3.5" /> Browse
                                                    </span>
                                                    <input
                                                        type="file"
                                                        className="hidden"
                                                        onChange={(e) => setRevisionFile(e.target.files?.[0] ?? null)}
                                                    />
                                                </label>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-medium text-zinc-600 mb-1">
                                                    Revision Summary
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={revisionSummary}
                                                    onChange={(e) => setRevisionSummary(e.target.value)}
                                                    placeholder="e.g. Executed signature page & updated indemnity clause"
                                                    className="w-full h-9 rounded-md border border-zinc-300 bg-white px-3 text-zinc-900"
                                                />
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="submit"
                                                    disabled={uploadingRevision || !revisionFile}
                                                    className="h-9 px-3.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white rounded-md font-medium"
                                                >
                                                    {uploadingRevision ? 'Committing...' : 'Commit Revision'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setShowRevisionForm(false);
                                                        setRevisionFile(null);
                                                        setRevisionSummary('');
                                                    }}
                                                    className="h-9 px-3 border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 rounded-md"
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        </form>
                                    )}
                                </div>
                            )}

                            {doc.status !== 'draft' && (doc.versions?.length ?? 0) > 1 && (
                                <p className="text-xs text-zinc-500">
                                    Rollback is available when the document is in <span className="font-medium text-zinc-700">Draft</span> state.
                                </p>
                            )}

                            <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100">
                                {doc.versions?.map((ver) => {
                                    const isCurrent = ver.id === doc.current_version_id;
                                    const isConfirming = confirmRollbackId === ver.id;
                                    return (
                                        <div
                                            key={ver.id}
                                            className="p-3.5 flex items-start justify-between gap-4 text-sm"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono font-semibold text-zinc-900">
                                                        v{ver.version_number}.0
                                                    </span>
                                                    {isCurrent && (
                                                        <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-white text-xs font-medium">
                                                            HEAD
                                                        </span>
                                                    )}
                                                    <span className="text-zinc-400 font-mono text-xs">
                                                        {formatBytes(ver.file_size)}
                                                    </span>
                                                </div>
                                                <p className="text-zinc-700 mt-1">{ver.change_summary}</p>
                                                <p className="font-mono text-xs text-zinc-400 mt-1 truncate">
                                                    SHA256: {ver.sha256_hash}
                                                </p>
                                            </div>

                                            {canManage && doc.status === 'draft' && !isCurrent && (
                                                <div className="shrink-0">
                                                    {isConfirming ? (
                                                        <div className="flex items-center gap-1.5">
                                                            <button
                                                                disabled={rollingBack}
                                                                onClick={() => confirmRollback(ver.id)}
                                                                className="h-8 px-2.5 bg-zinc-900 text-white rounded text-xs font-medium"
                                                            >
                                                                {rollingBack ? 'Reverting...' : 'Confirm'}
                                                            </button>
                                                            <button
                                                                onClick={() => setConfirmRollbackId(null)}
                                                                className="h-8 px-2 border border-zinc-300 rounded text-xs"
                                                            >
                                                                Cancel
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <button
                                                            onClick={() => setConfirmRollbackId(ver.id)}
                                                            className="h-8 px-2.5 border border-zinc-300 hover:bg-zinc-50 rounded text-sm font-medium inline-flex items-center gap-1"
                                                        >
                                                            <RotateCcw className="w-3.5 h-3.5" /> Rollback
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {tab === 'access' && (
                        <AccessControlPanel
                            resourceType="document"
                            resourceId={doc.id}
                            canManage={canManage}
                            onChanged={(msg) => {
                                onMutated(msg);
                                loadDetails(doc.id);
                            }}
                        />
                    )}

                    {tab === 'audit' && (
                        <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100">
                            {auditLogs.map((log) => (
                                <div key={log.id} className="p-3.5 text-sm flex items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <span className="font-mono font-medium text-zinc-900">{log.action}</span>
                                        {log.new_values && (
                                            <pre className="text-xs text-zinc-500 mt-1 overflow-x-auto bg-zinc-50 p-2 rounded border border-zinc-100">
                                                {JSON.stringify(log.new_values, null, 2)}
                                            </pre>
                                        )}
                                    </div>
                                    <div className="text-right text-xs font-mono text-zinc-400 shrink-0">
                                        <div>{new Date(log.created_at).toLocaleString()}</div>
                                        <div>{log.ip_address ?? 'internal'}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
