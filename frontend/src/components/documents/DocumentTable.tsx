import { Download, Eye } from 'lucide-react';
import { type DmsDocument, formatBytes } from '../../api/client';
import { FileTypeIcon } from '../common/FileTypeIcon';
import { StatusBadge } from '../common/StatusBadge';

interface DocumentTableProps {
    documents: DmsDocument[];
    loading: boolean;
    selectedDocId?: string;
    onSelect: (docId: string) => void;
    onDownload: (docId: string) => void;
}

export function DocumentTable({
    documents,
    loading,
    selectedDocId,
    onSelect,
    onDownload,
}: DocumentTableProps) {
    return (
        <main className="flex-1 overflow-auto bg-white">
            <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-zinc-50/95 backdrop-blur-xs border-b border-zinc-200 text-[11px] font-medium uppercase tracking-wider text-zinc-500 z-10">
                    <tr>
                        <th className="py-2.5 px-4 w-36">Reference</th>
                        <th className="py-2.5 px-4">Document</th>
                        <th className="py-2.5 px-4 w-32">State</th>
                        <th className="py-2.5 px-4 w-24 hidden sm:table-cell">Revision</th>
                        <th className="py-2.5 px-4 w-28 hidden md:table-cell">Size</th>
                        <th className="py-2.5 px-4 w-36 hidden lg:table-cell">Updated</th>
                        <th className="py-2.5 px-4 w-24 text-right"></th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                    {loading ? (
                        <tr>
                            <td colSpan={7} className="py-12 text-center text-zinc-400">
                                Querying PostgreSQL index...
                            </td>
                        </tr>
                    ) : documents.length === 0 ? (
                        <tr>
                            <td colSpan={7} className="py-16 text-center">
                                <p className="text-sm font-medium text-zinc-700">No documents in this view</p>
                                <p className="text-xs text-zinc-400 mt-1">
                                    Upload a file or clear active search filters.
                                </p>
                            </td>
                        </tr>
                    ) : (
                        documents.map((doc) => {
                            const isSelected = selectedDocId === doc.id;
                            return (
                                <tr
                                    key={doc.id}
                                    onClick={() => onSelect(doc.id)}
                                    className={`group cursor-pointer transition ${isSelected ? 'bg-zinc-100/90' : 'hover:bg-zinc-50'
                                        }`}
                                >
                                    <td className="py-2.5 px-4 font-mono text-[11px] font-medium text-zinc-600 tabular-nums whitespace-nowrap">
                                        {doc.reference_code}
                                    </td>
                                    <td className="py-2.5 px-4">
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
                                                                className="text-[10px] font-mono text-zinc-500 bg-zinc-100 px-1.5 rounded"
                                                            >
                                                                {t}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="py-2.5 px-4 whitespace-nowrap">
                                        <StatusBadge status={doc.status} />
                                    </td>
                                    <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-500 tabular-nums hidden sm:table-cell">
                                        v{doc.current_version?.version_number ?? 1}.0
                                    </td>
                                    <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-500 tabular-nums hidden md:table-cell">
                                        {formatBytes(doc.current_version?.file_size)}
                                    </td>
                                    <td className="py-2.5 px-4 text-[11px] text-zinc-500 tabular-nums hidden lg:table-cell">
                                        {new Date(doc.updated_at).toLocaleDateString()}
                                    </td>
                                    <td
                                        className="py-2.5 px-4 text-right whitespace-nowrap"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <div className="inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                                            <button
                                                onClick={() => onSelect(doc.id)}
                                                title="Inspect & Preview"
                                                className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded"
                                            >
                                                <Eye className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                onClick={() => onDownload(doc.id)}
                                                title="Download Original"
                                                className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 rounded"
                                            >
                                                <Download className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })
                    )}
                </tbody>
            </table>
        </main>
    );
}