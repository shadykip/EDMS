import { FileCode2, FileSpreadsheet, FileText, Image as ImageIcon } from 'lucide-react';

export function FileTypeIcon({ mime }: { mime?: string }) {
    if (!mime) return <FileText className="w-4 h-4 text-zinc-400 shrink-0" />;
    if (mime === 'application/pdf') return <FileText className="w-4 h-4 text-rose-600 shrink-0" />;
    if (mime.startsWith('image/')) return <ImageIcon className="w-4 h-4 text-sky-600 shrink-0" />;
    if (mime.includes('spreadsheet') || mime === 'text/csv') {
        return <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />;
    }
    return <FileCode2 className="w-4 h-4 text-zinc-500 shrink-0" />;
}