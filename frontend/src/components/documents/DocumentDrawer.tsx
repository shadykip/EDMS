import React, { useEffect, useState } from 'react';
import {
    Archive,
    ArrowUpRight,
    CheckCircle2,
    Clock,
    Download,
    Eye,
    GitBranch,
    History,
    Lock,
    RotateCcw,
    Upload,
    UserPlus,
    X,
} from 'lucide-react';
import { api, type AuditEntry, type DmsDocument, formatBytes } from '../../api/client';
import { FileTypeIcon } from '../common/FileTypeIcon';
import { STATUS_CONFIG, StatusBadge } from '../common/StatusBadge';

interface DocumentDrawerProps {
    documentId: string | null;
    onClose: () => void;
    onMutated: (message: string) => void;
}

export function DocumentDrawer({ documentId, onClose, onMutated }: DocumentDrawerProps) {
    const [doc, setDoc] = useState<DmsDocument | null>(null);
    const [canManage, setCanManage] = useState(false);
    const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [previewMime, setPreviewMime] = useState('');
    const [tab, setTab] = useState<'preview' | 'versions' | 'access' | 'audit'>('preview');

    const [granteeType, setGranteeType] = useState<'user' | 'department'>('department');
    const [granteeId, setGranteeId] = useState('');
    const [accessLevel, setAccessLevel] = useState<'view' | 'manage'>('view');

    useEffect(() => {
        if (!documentId) {
            setDoc(null);
            return;
        }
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

    async function changeStatus(status: DmsDocument['status']) {
        try {
            await api.request(`/documents/${doc!.id}/status`, {
                method: 'POST',
                body: JSON.stringify({ status }),
            });
            onMutated(`Status updated to ${STATUS_CONFIG[status].label}`);
            await loadDetails(doc!.id);
        } catch (err: any) {
            alert(err.message);
        }
    }

    async function uploadRevision(file: File) {
        const summary = prompt('Revision summary:') || 'Uploaded new revision';
        const form = new FormData();
        form.append('file', file);
        form.append('change_summary', summary);
        try {
            await api.request(`/documents/${doc!.id}/versions`, { method: 'POST', body: form });
            onMutated('New revision committed');
            await loadDetails(doc!.id);
        } catch (err: any) {
            alert(err.message);
        }
    }

    async function rollback(versionId: string) {
        if (!confirm('Revert active document pointer to this version?')) return;
        try {
            await api.request(`/documents/${doc!.id}/rollback/${versionId}`, { method: 'POST' });
            onMutated('Rolled back active version');
            await loadDetails(doc!.id);
        } catch (err: any) {
            alert(err.message);
        }
    }

    async function grantAccess(e: React.FormEvent) {
        e.preventDefault();
        if (!granteeId.trim()) return;
        try {
            await api.request('/permissions', {
                method: 'POST',
                body: JSON.stringify({
                    resource_type: 'document',
                    resource_id: doc!.id,
                    grantee_type: granteeType,
                    grantee_id: granteeId.trim(),
                    access_level: accessLevel,
                }),
            });
            onMutated(`Granted ${accessLevel} access to ${granteeId.trim()}`);
            setGranteeId('');
            await loadDetails(doc!.id);
        } catch (err: any) {
            alert(err.message);
        }
    }

    return (
        <div className="fixed inset-0 z-40 flex justify-end bg-zinc-950/30 backdrop-blur-[1px]">
            <div className="w-full max-w-3xl bg-white h-full border-l border-zinc-200 shadow-2xl flex flex-col">
                <div className="px-5 py-3.5 border-b border-zinc-200 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-medium text-zinc-500">
                                {doc.reference_code}
                            </span>
                            <StatusBadge status={doc.status} />
                        </div>
                        <h2 className="text-base font-semibold text-zinc-900 mt-1 truncate">{doc.title}</h2>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {canManage && doc.status === 'draft' && (
                            <button
                                onClick={() => changeStatus('pending_approval')}
                                className="h-7 px-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded text-xs font-medium inline-flex items-center gap-1"
                            >
                                <Clock className="w-3 h-3" /> Request Approval
                            </button>
                        )}
                        {canManage && doc.status === 'pending_approval' && (
                            <>
                                <button
                                    onClick={() => changeStatus('approved')}
                                    className="h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-medium inline-flex items-center gap-1"
                                >
                                    <CheckCircle2 className="w-3 h-3" /> Approve
                                </button>
                                <button
                                    onClick={() => changeStatus('draft')}
                                    className="h-7 px-2.5 border border-zinc-300 hover:bg-zinc-50 text-zinc-700 rounded text-xs font-medium"
                                >
                                    Reject
                                </button>
                            </>
                        )}
                        {canManage && doc.status === 'approved' && (
                            <button
                                onClick={() => changeStatus('archived')}
                                className="h-7 px-2.5 border border-zinc-300 hover:bg-zinc-50 text-zinc-700 rounded text-xs font-medium inline-flex items-center gap-1"
                            >
                                <Archive className="w-3 h-3" /> Archive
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

                <div className="px-5 border-b border-zinc-200 flex items-center gap-5 text-xs bg-zinc-50/70">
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
                                onClick={() => setTab(t.id as any)}
                                className={`py-2.5 inline-flex items-center gap-1.5 border-b-2 font-medium transition ${tab === t.id
                                    ? 'border-zinc-900 text-zinc-900'
                                    : 'border-transparent text-zinc-500 hover:text-zinc-800'
                                    }`}
                            >
                                <Icon className="w-3.5 h-3.5" />
                                <span>{t.label}</span>
                            </button>
                        );
                    })}
                </div>

                <div className="flex-1 overflow-y-auto p-5">
                    {tab === 'preview' && (
                        <div className="h-full flex flex-col">
                            {!previewUrl ? (
                                <div className="flex-1 flex items-center justify-center text-xs text-zinc-400">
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
                                    sandbox="allow-same-origin"
                                    title="Sandboxed Document Preview"
                                    className="w-full flex-1 rounded-lg border border-zinc-200 bg-white"
                                />
                            ) : (
                                <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-zinc-300 rounded-lg p-8 text-center">
                                    <FileTypeIcon mime={previewMime} />
                                    <p className="text-xs font-medium text-zinc-800 mt-3">
                                        Inline browser preview unavailable for {previewMime}
                                    </p>
                                    <button
                                        onClick={triggerDownload}
                                        className="mt-3 h-8 px-3 bg-zinc-900 text-white rounded text-xs font-medium inline-flex items-center gap-1.5"
                                    >
                                        <ArrowUpRight className="w-3.5 h-3.5" /> Download Original File
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {tab === 'versions' && (
                        <div className="space-y-4">
                            {canManage && doc.status !== 'archived' && (
                                <div className="p-3.5 rounded-lg border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-4">
                                    <div>
                                        <p className="text-xs font-medium text-zinc-900">Commit New Revision</p>
                                        <p className="text-[11px] text-zinc-500">
                                            Appends an immutable version and returns state to Draft.
                                        </p>
                                    </div>
                                    <label className="cursor-pointer h-8 px-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded text-xs font-medium inline-flex items-center gap-1.5">
                                        <Upload className="w-3.5 h-3.5" />
                                        <span>Upload Revision</span>
                                        <input
                                            type="file"
                                            className="hidden"
                                            onChange={(e) => {
                                                const f = e.target.files?.[0];
                                                if (f) uploadRevision(f);
                                            }}
                                        />
                                    </label>
                                </div>
                            )}

                            <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100">
                                {doc.versions?.map((ver) => {
                                    const isCurrent = ver.id === doc.current_version_id;
                                    return (
                                        <div
                                            key={ver.id}
                                            className="p-3.5 flex items-start justify-between gap-4 text-xs"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono font-semibold text-zinc-900">
                                                        v{ver.version_number}.0
                                                    </span>
                                                    {isCurrent && (
                                                        <span className="px-1.5 py-0.2 rounded bg-zinc-900 text-white text-[10px] font-medium">
                                                            HEAD
                                                        </span>
                                                    )}
                                                    <span className="text-zinc-400 font-mono text-[11px]">
                                                        {formatBytes(ver.file_size)}
                                                    </span>
                                                </div>
                                                <p className="text-zinc-700 mt-1">{ver.change_summary}</p>
                                                <p className="font-mono text-[10px] text-zinc-400 mt-1 truncate">
                                                    SHA256: {ver.sha256_hash}
                                                </p>
                                            </div>

                                            {canManage && doc.status === 'draft' && !isCurrent && (
                                                <button
                                                    onClick={() => rollback(ver.id)}
                                                    className="h-7 px-2.5 border border-zinc-300 hover:bg-zinc-50 rounded text-[11px] font-medium inline-flex items-center gap-1 shrink-0"
                                                >
                                                    <RotateCcw className="w-3 h-3" /> Rollback
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {tab === 'access' && (
                        <form onSubmit={grantAccess} className="max-w-md space-y-4 text-xs">
                            <div>
                                <h3 className="font-medium text-zinc-900">Grant Resource Access</h3>
                                <p className="text-zinc-500 mt-0.5">
                                    Assign explicit View-Only or Manage privileges to a user or department.
                                </p>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                                <select
                                    value={granteeType}
                                    onChange={(e) => setGranteeType(e.target.value as any)}
                                    className="h-8 rounded-md border border-zinc-300 px-2.5 bg-white"
                                >
                                    <option value="department">Department</option>
                                    <option value="user">User ID</option>
                                </select>
                                <select
                                    value={accessLevel}
                                    onChange={(e) => setAccessLevel(e.target.value as any)}
                                    className="h-8 rounded-md border border-zinc-300 px-2.5 bg-white"
                                >
                                    <option value="view">View Only</option>
                                    <option value="manage">Edit / Manage</option>
                                </select>
                            </div>
                            <input
                                type="text"
                                required
                                value={granteeId}
                                onChange={(e) => setGranteeId(e.target.value)}
                                placeholder={granteeType === 'department' ? 'Department name (e.g. Finance)' : 'User ID'}
                                className="w-full h-8 rounded-md border border-zinc-300 px-3"
                            />
                            <button
                                type="submit"
                                className="h-8 px-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md font-medium inline-flex items-center gap-1.5"
                            >
                                <UserPlus className="w-3.5 h-3.5" /> Add Permission
                            </button>
                        </form>
                    )}

                    {tab === 'audit' && (
                        <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100">
                            {auditLogs.map((log) => (
                                <div key={log.id} className="p-3 text-xs flex items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <span className="font-mono font-medium text-zinc-900">{log.action}</span>
                                        {log.new_values && (
                                            <pre className="text-[11px] text-zinc-500 mt-1 overflow-x-auto">
                                                {JSON.stringify(log.new_values)}
                                            </pre>
                                        )}
                                    </div>
                                    <div className="text-right text-[11px] font-mono text-zinc-400 shrink-0">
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