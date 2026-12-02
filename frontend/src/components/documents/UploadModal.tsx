import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api, type DmsDocument } from '../../api/client';

interface UploadModalProps {
    open: boolean;
    folderId?: string;
    onClose: () => void;
    onUploaded: (doc: DmsDocument) => void;
}

export function UploadModal({ open, folderId, onClose, onUploaded }: UploadModalProps) {
    const [title, setTitle] = useState('');
    const [tags, setTags] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');

    if (!open) return null;

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!file || !title.trim()) return;
        setUploading(true);
        setError('');

        try {
            const form = new FormData();
            form.append('file', file);
            form.append('title', title.trim());
            if (folderId) form.append('folder_id', folderId);
            tags
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean)
                .forEach((tag, idx) => form.append(`tags[${idx}]`, tag));

            const res = await api.request<{ data: DmsDocument }>('/documents', {
                method: 'POST',
                body: form,
            });

            setTitle('');
            setTags('');
            setFile(null);
            onUploaded(res.data);
            onClose();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setUploading(false);
        }
    }

    return (
        <div className="fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[1px] flex items-center justify-center p-4">
            <form
                onSubmit={handleSubmit}
                className="bg-white border border-zinc-200 rounded-lg max-w-md w-full p-5 space-y-4 shadow-xl text-xs"
            >
                <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                    <span className="font-semibold text-sm text-zinc-900">Register Document</span>
                    <button type="button" onClick={onClose} className="text-zinc-400 hover:text-zinc-800">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {error && (
                    <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-700">
                        {error}
                    </div>
                )}

                <div className="space-y-1">
                    <label className="font-medium text-zinc-700 block">Title</label>
                    <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Vendor Compliance Policy 2026"
                        className="w-full h-8 rounded-md border border-zinc-300 px-2.5 focus:outline-none focus:border-zinc-500"
                    />
                </div>

                <div className="space-y-1">
                    <label className="font-medium text-zinc-700 block">Tags (comma separated)</label>
                    <input
                        type="text"
                        value={tags}
                        onChange={(e) => setTags(e.target.value)}
                        placeholder="legal, iso27001, policy"
                        className="w-full h-8 rounded-md border border-zinc-300 px-2.5 focus:outline-none focus:border-zinc-500"
                    />
                </div>

                <div className="space-y-1">
                    <label className="font-medium text-zinc-700 block">Binary File</label>
                    <input
                        type="file"
                        required
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                        className="w-full text-xs file:mr-3 file:h-8 file:px-3 file:rounded-md file:border-0 file:bg-zinc-100 file:text-zinc-800 file:font-medium hover:file:bg-zinc-200"
                    />
                    <p className="text-[11px] text-zinc-400">
                        Verified via magic-byte inspection (PDF, DOCX, XLSX, PPTX, PNG, JPG, TXT, CSV).
                    </p>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-8 px-3 rounded-md text-zinc-600 hover:bg-zinc-100 font-medium"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={uploading}
                        className="h-8 px-3.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white font-medium disabled:opacity-50"
                    >
                        {uploading ? 'Ingesting...' : 'Upload & Index'}
                    </button>
                </div>
            </form>
        </div>
    );
}