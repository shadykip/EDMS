import {
    Archive,
    CheckCircle2,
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

    return (
        <aside
            className={`${mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden lg:flex'
                } w-60 bg-zinc-950 text-zinc-300 flex-col border-r border-zinc-800/80 shrink-0`}
        >
            <div className="h-12 px-4 flex items-center justify-between border-b border-zinc-800/80">
                <NavLink to="/documents" className="flex items-center gap-2 text-white">
                    <div className="w-6 h-6 rounded bg-white text-zinc-950 flex items-center justify-center">
                        <Shield className="w-3.5 h-3.5 stroke-[2.2]" />
                    </div>
                    <span className="font-semibold text-sm tracking-tight">VaultDMS</span>
                </NavLink>
                <button onClick={onCloseMobile} className="lg:hidden text-zinc-400 hover:text-white">
                    <X className="w-4 h-4" />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-6">
                <div>
                    <div className="px-2 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Repository
                    </div>
                    <nav className="space-y-0.5 text-xs">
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
                                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md transition ${isActive
                                        ? 'bg-zinc-800/90 text-white font-medium'
                                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                                        }`}
                                >
                                    <Icon className="w-3.5 h-3.5 shrink-0" />
                                    <span>{item.label}</span>
                                </button>
                            );
                        })}
                    </nav>
                </div>

                <div>
                    <div className="px-2 mb-1.5 flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                            Directories
                        </span>
                        <button
                            onClick={onCreateFolder}
                            title="Create Directory"
                            className="text-zinc-400 hover:text-white p-0.5 rounded"
                        >
                            <FolderPlus className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    <nav className="space-y-0.5 text-xs">
                        {folders.length === 0 ? (
                            <p className="px-2.5 py-1 text-[11px] text-zinc-600">No subdirectories</p>
                        ) : (
                            folders.map((folder) => {
                                const isSelected = folderId === folder.id;
                                return (
                                    <button
                                        key={folder.id}
                                        onClick={() => {
                                            navigate(`/folders/${folder.id}`);
                                            onCloseMobile();
                                        }}
                                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md transition ${isSelected
                                            ? 'bg-zinc-800/90 text-white font-medium'
                                            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                                            }`}
                                    >
                                        {isSelected ? (
                                            <FolderOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                        ) : (
                                            <FolderClosed className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                                        )}
                                        <span className="truncate">{folder.name}</span>
                                    </button>
                                );
                            })
                        )}
                    </nav>
                </div>
            </div>

            <div className="p-3 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-200 truncate">{user?.name}</div>
                    <div className="text-[11px] text-zinc-500 truncate">
                        {user?.role} {user?.department ? `· ${user.department}` : ''}
                    </div>
                </div>
                <button
                    onClick={logout}
                    title="Sign out"
                    className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-md transition"
                >
                    <LogOut className="w-3.5 h-3.5" />
                </button>
            </div>
        </aside>
    );
}