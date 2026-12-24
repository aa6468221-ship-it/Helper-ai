import { useState } from 'react';
import {
  BarChart3,
  Bookmark,
  BookOpen,
  ClipboardCheck,
  FileText,
  MessageSquarePlus,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Pin,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation, ThemeMode, ViewId } from '../types';
import { filterAndSortConversations } from '../utils/examMath';
import { HelperLogo } from './HelperLogo';

interface SidebarProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  onNewChat: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onTogglePinConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  isCollapsedDesktop: boolean;
  onCollapseDesktop: () => void;
  hasActiveExamDraft: boolean;
}

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof BookOpen }> = [
  { id: 'study', label: 'Study Material', icon: BookOpen },
  { id: 'test-generator', label: 'Test Generator', icon: FileText },
  { id: 'exam', label: 'Exam Mode', icon: ClipboardCheck },
  { id: 'performance', label: 'Performance', icon: BarChart3 },
  { id: 'saved', label: 'Saved Items', icon: Bookmark },
];

export function Sidebar({
  activeView,
  onNavigate,
  onNewChat,
  conversations,
  activeConversationId,
  onSelectConversation,
  onRenameConversation,
  onTogglePinConversation,
  onDeleteConversation,
  theme,
  onToggleTheme,
  isOpenMobile,
  onCloseMobile,
  isCollapsedDesktop,
  onCollapseDesktop,
  hasActiveExamDraft,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const { pinned, recent } = filterAndSortConversations(conversations, searchQuery);

  const startRename = (c: Conversation) => {
    setMenuOpenId(null);
    setRenamingId(c.id);
    setRenameDraft(c.title);
  };

  const commitRename = (id: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) onRenameConversation(id, trimmed);
    setRenamingId(null);
  };

  const renderConversationRow = (c: Conversation) => {
    const isActive = activeView === 'chat' && activeConversationId === c.id;
    const isMenuOpen = menuOpenId === c.id;

    if (renamingId === c.id) {
      return (
        <div key={c.id} className="px-2 py-1">
          <input
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename(c.id);
              if (e.key === 'Escape') setRenamingId(null);
            }}
            onBlur={() => commitRename(c.id)}
            autoFocus
            aria-label={`Rename conversation ${c.title}`}
            className="w-full rounded-md border border-blue-600 bg-white dark:bg-[#1a1d26] px-2.5 py-1.5 text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none"
          />
        </div>
      );
    }

    return (
      <div key={c.id} className="group relative flex items-center">
        <button
          type="button"
          onClick={() => {
            onSelectConversation(c.id);
            onCloseMobile();
          }}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 pr-9 text-left text-[13px] transition-colors cursor-pointer ${
            isActive
              ? 'bg-slate-200/80 dark:bg-slate-800/90 text-slate-900 dark:text-white font-medium'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
          }`}
        >
          {c.pinned && <Pin className="w-3 h-3 shrink-0 text-blue-700 dark:text-blue-400" />}
          <span className="truncate flex-1">{c.title}</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpenId(isMenuOpen ? null : c.id);
          }}
          aria-label={`Options for ${c.title}`}
          className={`absolute right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-300/60 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-opacity cursor-pointer ${
            isMenuOpen || isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {isMenuOpen && (
          <div
            className="absolute right-1 top-9 z-30 w-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#191d27] p-1 shadow-lg text-[13px]"
            onMouseLeave={() => setMenuOpenId(null)}
          >
            <button
              type="button"
              onClick={() => startRename(c)}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Rename</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onTogglePinConversation(c.id);
                setMenuOpenId(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{c.pinned ? 'Unpin' : 'Pin'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteConversation(c.id);
                setMenuOpenId(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#F4F5F7] dark:bg-[#0B0D11] border-r border-slate-200/80 dark:border-slate-800/90 text-slate-800 dark:text-slate-200">
      {/* Top Brand Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 rounded-lg px-1 py-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <HelperLogo size={26} />
          <span className="font-display text-[17px] font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            HELPER
          </span>
        </button>

        <button
          type="button"
          onClick={onCollapseDesktop}
          className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          aria-label="Collapse sidebar"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* New Chat Button */}
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#14171F] px-3 py-2.5 text-[13.5px] font-medium text-slate-900 dark:text-slate-100 shadow-xs hover:bg-slate-50 dark:hover:bg-[#1A1E28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Primary Workspace Links */}
      <nav aria-label="Workspace tools" className="px-3 py-1 space-y-0.5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onNavigate(id);
                onCloseMobile();
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-slate-200/80 dark:bg-slate-800/90 text-slate-900 dark:text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span>{label}</span>
              </span>
              {id === 'exam' && hasActiveExamDraft && (
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  In progress
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Hairline Divider */}
      <div className="mx-3 my-2.5 border-t border-slate-200/80 dark:border-slate-800/80" />

      {/* Chat History Header & Search */}
      <div className="px-3 pb-2">
        <p className="px-2 pb-1.5 text-[12px] font-medium text-slate-500 dark:text-slate-400">
          Chat History
        </p>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search conversations"
            className="w-full rounded-lg border border-transparent bg-slate-200/60 dark:bg-[#14171F] py-1.5 pl-8 pr-2.5 text-[13px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600/60 focus:bg-white dark:focus:bg-[#181C25] focus:outline-none transition-colors"
          />
        </div>
      </div>

      {/* Scrollable Conversations List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-3 pb-3 space-y-3">
        {pinned.length > 0 && (
          <div className="space-y-0.5">
            <p className="px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Pinned
            </p>
            {pinned.map(renderConversationRow)}
          </div>
        )}

        {recent.length > 0 && (
          <div className="space-y-0.5">
            {pinned.length > 0 && (
              <p className="px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Recent
              </p>
            )}
            {recent.map(renderConversationRow)}
          </div>
        )}

        {pinned.length === 0 && recent.length === 0 && (
          <p className="px-2.5 py-4 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            {searchQuery.trim()
              ? 'No matching conversations found.'
              : 'Your study conversations will appear here.'}
          </p>
        )}
      </div>

      {/* Footer Controls */}
      <div className="border-t border-slate-200/80 dark:border-slate-800/80 px-3 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onNavigate('settings');
            onCloseMobile();
          }}
          className={`flex flex-1 items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeView === 'settings'
              ? 'bg-slate-200/80 dark:bg-slate-800/90 text-slate-900 dark:text-white font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span>Settings</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar (hidden when mobile drawer is active to avoid duplicate controls) */}
      {!isCollapsedDesktop && !isOpenMobile && (
        <aside className="hidden lg:block w-[264px] shrink-0 h-full">{sidebarContent}</aside>
      )}

      {/* Mobile drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-[280px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
