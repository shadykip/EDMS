import { useEffect, useMemo, useState } from 'react';
import {
    Archive,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock,
    FolderClosed,
    FolderOpen,
    FolderPlus,
    Inbox,
    Layers,
    LogOut,
    Shield,
    X,
} from 'lucide-react';
import { NavLink, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { type Folder } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
    folders: Folder[];
    mobileOpen: boolean;
    onCloseMobile: () => void;
    onCreateFolder: () => void;
}

const REPO_VIEWS = [
    { status: '', label: 'All Documents', icon: Inbox },
    { status: 'pending_approval', label: 'Approval Queue', icon: Clock },
    { status: 'draft', label: 'Working Drafts', icon: Layers },
    { status: 'approved', label: 'Approved Records', icon: CheckCircle2 },
    { status: 'archived', label: 'Archived Vault', icon: Archive },
];

export function Sidebar({
    folders,
    mobileOpen,
    onCloseMobile,
    onCreateFolder,
}: SidebarProps) {
    const { user, logout } = useAuth();
    const { folderId } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const activeStatus = searchParams.get('status') ?? '';
    const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

    const folderMap = useMemo(() => {
        const map = new Map<string, Folder>();
        folders.forEach((f) => map.set(f.id, f));
        return map;
    }, [folders]);

    const childrenByParent = useMemo(() => {
        const map = new Map<string | null, Folder[]>();
        folders.forEach((f) => {
            const key = f.parent_id && folderMap.has(f.parent_id) ? f.parent_id : null;
            const list = map.get(key) ?? [];
            list.push(f);
            map.set(key, list);
        });
        return map;
    }, [folders, folderMap]);

    // Auto-expand active folder and all its ancestors
    useEffect(() => {
        if (!folderId) return;
        setExpandedIds((prev) => {
            const next = new Set(prev);
            let curr: Folder | undefined = folderMap.get(folderId);
            while (curr) {
                next.add(curr.id);
                curr = curr.parent_id ? folderMap.get(curr.parent_id) : undefined;
            }
            return next;
        });
    }, [folderId, folderMap]);

    function toggleExpand(id: string) {
        setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    function renderFolderNode(folder: Folder, depth = 0) {
        const children = childrenByParent.get(folder.id) ?? [];
        const hasChildren = children.length > 0;
        const isSelected = folderId === folder.id;
        const isExpanded = expandedIds.has(folder.id);

        return (
            <div key={folder.id}>
                <div
                    style={{ paddingLeft: `${8 + depth * 14}px` }}
                    className={`group flex items-center gap-1 pr-2 py-1.5 rounded-md transition ${
                        isSelected
                            ? 'bg-zinc-800 text-white font-medium ring-1 ring-zinc-700'
                            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                    }`}
                >
                    {hasChildren ? (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(folder.id);
                            }}
                            className="p-0.5 text-zinc-500 hover:text-zinc-200 rounded shrink-0"
                        >
                            {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                            )}
                        </button>
                    ) : (
                        <span className="w-4.5 shrink-0" />
                    )}

                    <button
                        type="button"
                        onClick={() => {
                            navigate(`/folders/${folder.id}`);
                            onCloseMobile();
                        }}
                        className="flex-1 flex items-center gap-2 min-w-0 text-left"
                    >
                        {isSelected ? (
                            <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
                        ) : (
                            <FolderClosed className="w-4 h-4 text-zinc-500 group-hover:text-zinc-300 shrink-0" />
                        )}
                        <span className="truncate">{folder.name}</span>
                    </button>
                </div>

                {hasChildren && isExpanded && (
                    <div className="mt-0.5 space-y-0.5">
                        {children.map((child) => renderFolderNode(child, depth + 1))}
                    </div>
                )}
            </div>
        );
    }

    const rootFolders = childrenByParent.get(null) ?? [];

    return (
        <aside
            className={`${
                mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden lg:flex'
            } w-64 bg-zinc-950 text-zinc-300 flex-col border-r border-zinc-800/80 shrink-0`}
        >
            <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-800/80">
                <NavLink to="/documents" className="flex items-center gap-2 text-white">
                    <div className="w-6 h-6 rounded bg-white text-zinc-950 flex items-center justify-center">
                        <Shield className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <span className="font-semibold text-base tracking-tight">VaultDMS</span>
                </NavLink>
                <button onClick={onCloseMobile} className="lg:hidden text-zinc-400 hover:text-white">
                    <X className="w-4 h-4" />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-6">
                <div>
                    <div className="px-2 mb-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Repository
                    </div>
                    <nav className="space-y-0.5 text-sm">
                        {REPO_VIEWS.map((item) => {
                            const Icon = item.icon;
                            const isActive = !folderId && activeStatus === item.status;
                            const to = item.status ? `/documents?status=${item.status}` : '/documents';
                            return (
                                <button
                                    key={item.status || 'all'}
                                    onClick={() => {
                                        navigate(to);
                                        onCloseMobile();
                                    }}
                                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md transition ${
                                        isActive
                                            ? 'bg-zinc-800/90 text-white font-medium'
                                            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                                    }`}
                                >
                                    <Icon className="w-4 h-4 shrink-0" />
                                    <span>{item.label}</span>
                                </button>
                            );
                        })}
                    </nav>
                </div>

                <div>
                    <div className="px-2 mb-1.5 flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                            Directories
                        </span>
                        <button
                            onClick={onCreateFolder}
                            title={folderId ? 'Create Subdirectory' : 'Create Directory'}
                            className="text-zinc-400 hover:text-white p-0.5 rounded"
                        >
                            <FolderPlus className="w-4 h-4" />
                        </button>
                    </div>
                    <nav className="space-y-0.5 text-sm">
                        {rootFolders.length === 0 ? (
                            <p className="px-2.5 py-1 text-sm text-zinc-600">No directories</p>
                        ) : (
                            rootFolders.map((folder) => renderFolderNode(folder, 0))
                        )}
                    </nav>
                </div>
            </div>

            <div className="p-3 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <div className="text-sm font-medium text-zinc-200 truncate">{user?.name}</div>
                    <div className="text-xs text-zinc-500 truncate">
                        {user?.role} {user?.department ? `· ${user.department}` : ''}
                    </div>
                </div>
                <button
                    onClick={logout}
                    title="Sign out"
                    className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-md transition"
                >
                    <LogOut className="w-4 h-4" />
                </button>
            </div>
        </aside>
    );
}
