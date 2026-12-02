import { type DmsDocument } from '../../api/client';

export const STATUS_CONFIG: Record<
    DmsDocument['status'],
    { label: string; dot: string; text: string; bg: string }
> = {
    draft: {
        label: 'Draft',
        dot: 'bg-zinc-400',
        text: 'text-zinc-700',
        bg: 'bg-zinc-100 border-zinc-200',
    },
    pending_approval: {
        label: 'In Review',
        dot: 'bg-amber-500',
        text: 'text-amber-800',
        bg: 'bg-amber-50/80 border-amber-200/80',
    },
    approved: {
        label: 'Approved',
        dot: 'bg-emerald-500',
        text: 'text-emerald-800',
        bg: 'bg-emerald-50/80 border-emerald-200/80',
    },
    archived: {
        label: 'Archived',
        dot: 'bg-slate-500',
        text: 'text-slate-700',
        bg: 'bg-slate-100 border-slate-200',
    },
};

export function StatusBadge({ status }: { status: DmsDocument['status'] }) {
    const meta = STATUS_CONFIG[status];
    return (
        <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium ${meta.bg} ${meta.text}`}
        >
            <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
            {meta.label}
        </span>
    );
}