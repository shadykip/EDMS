import React, { useEffect, useRef } from 'react';
import { ChevronRight, Lock, Menu, Search, Upload, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { type Folder } from '../../api/client';

interface TopbarProps {
    activeFolder?: Folder;
    folderBreadcrumbs?: Folder[];
    statusFilter: string;
    searchQuery: string;
    onSearchChange: (value: string) => void;
    onSearchSubmit: () => void;
    onOpenMobileNav: () => void;
    onOpenUpload: () => void;
    onOpenFolderAccess?: () => void;
}

export function Topbar({
    activeFolder,
    folderBreadcrumbs = [],
    statusFilter,
    searchQuery,
    onSearchChange,
    onSearchSubmit,
    onOpenMobileNav,
    onOpenUpload,
    onOpenFolderAccess,
}: TopbarProps) {
    const navigate = useNavigate();
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
                e.preventDefault();
                inputRef.current?.focus();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    return (
        <header className="h-14 bg-white border-b border-zinc-200 px-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
                <button
                    onClick={onOpenMobileNav}
                    className="lg:hidden p-1.5 text-zinc-600 hover:bg-zinc-100 rounded-md"
                >
                    <Menu className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1.5 text-sm text-zinc-500 truncate">
                    <button
                        onClick={() => navigate('/documents?view=drive')}
                        className="hover:text-zinc-900 font-medium text-zinc-700"
                    >
                        Vault
                    </button>
                    {folderBreadcrumbs.map((crumb, idx) => {
                        const isLast = idx === folderBreadcrumbs.length - 1;
                        return (
                            <React.Fragment key={crumb.id}>
                                <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                                {isLast ? (
                                    <span className="text-zinc-900 font-medium truncate">{crumb.name}</span>
                                ) : (
                                    <button
                                        onClick={() => navigate(`/folders/${crumb.id}`)}
                                        className="hover:text-zinc-900 font-medium text-zinc-700 truncate"
                                    >
                                        {crumb.name}
                                    </button>
                                )}
                            </React.Fragment>
                        );
                    })}
                    {statusFilter && (
                        <>
                            <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                            <span className="text-zinc-900 font-medium capitalize">
                                {statusFilter.replace('_', ' ')}
                            </span>
                        </>
                    )}
                </div>
            </div>

            <form
                onSubmit={(e: React.FormEvent) => {
                    e.preventDefault();
                    onSearchSubmit();
                }}
                className="flex-1 max-w-md"
            >
                <div className="relative flex items-center">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-2.5 pointer-events-none" />
                    <input
                        ref={inputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Search DOC-ID, title, or indexed content..."
                        className="w-full h-9 pl-8 pr-8 rounded-md bg-zinc-100/80 border border-zinc-200/80 text-sm text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:outline-none focus:border-zinc-400 transition"
                    />
                    {searchQuery ? (
                        <button
                            type="button"
                            onClick={() => {
                                onSearchChange('');
                                onSearchSubmit();
                            }}
                            className="absolute right-2 text-zinc-400 hover:text-zinc-700"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    ) : (
                        <kbd className="hidden sm:inline-block absolute right-2 px-1.5 py-0.2 text-[10px] font-mono text-zinc-400 bg-white border border-zinc-200 rounded">
                            /
                        </kbd>
                    )}
                </div>
            </form>

            <div className="flex items-center gap-2 shrink-0">
                {activeFolder && onOpenFolderAccess && (
                    <button
                        type="button"
                        onClick={onOpenFolderAccess}
                        className="h-9 px-3 border border-zinc-300 hover:bg-zinc-50 text-zinc-700 rounded-md text-sm font-medium inline-flex items-center gap-1.5 transition"
                    >
                        <Lock className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Folder Access</span>
                    </button>
                )}

                <button
                    onClick={onOpenUpload}
                    className="h-9 px-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md text-sm font-medium inline-flex items-center gap-1.5 transition"
                >
                    <Upload className="w-4 h-4" />
                    <span>New Document</span>
                </button>
            </div>
        </header>
    );
}
