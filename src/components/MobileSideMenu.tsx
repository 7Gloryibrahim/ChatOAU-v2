import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  Compass,
  GraduationCap,
  HeartHandshake,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import type { AppSection, ChatSession, UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallControls';

interface MobileSideMenuProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  sessions: ChatSession[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onResetChat: () => void;
  onArchiveSession: (id: string) => void;
  onUnarchiveSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onNavigateSection: (section: AppSection) => void;
  onOpenSupport: (tierId?: string) => void;
  onSignOut: () => void;
  themeMode: ThemeMode;
  onSetThemeMode: (mode: ThemeMode) => void;
}

export default function MobileSideMenu({
  isOpen,
  onClose,
  userProfile,
  sessions,
  activeSessionId,
  onSelectSession,
  onResetChat,
  onArchiveSession,
  onUnarchiveSession,
  onDeleteSession,
  onNavigateSection,
  onOpenSupport,
  onSignOut,
  themeMode,
  onSetThemeMode,
}: MobileSideMenuProps) {
  const [showArchived, setShowArchived] = useState(false);

  if (!isOpen) return null;

  const activeChats = sessions.filter((s) => !s.archived);
  const archivedChats = sessions.filter((s) => s.archived);

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden bg-black/50 backdrop-blur-xs flex justify-start"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile menu, chat history, and settings"
    >
      <div className="w-80 max-w-[88vw] h-full bg-white dark:bg-slate-900 border-r border-[#0F2942]/15 dark:border-slate-800 p-4 flex flex-col justify-between overflow-y-auto">
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#0F2942]/10 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0F2942] text-[#C89B2B] flex items-center justify-center font-display font-bold text-xs shrink-0">
                OAU
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#0F2942] dark:text-white">
                  ChatOAU
                </h2>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                  Great Ife Companion
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#6B7280] hover:text-[#111827] dark:hover:text-white cursor-pointer"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Signed-in User Account Card */}
          <div className="rounded-xl bg-[#F8F8F6] dark:bg-slate-800/70 border border-[#0F2942]/10 dark:border-slate-700 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#0F2942] text-[#C89B2B] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0F2942] dark:text-white truncate">
                    {userProfile.firstName} {userProfile.lastName}
                  </p>
                  <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">
                    @{userProfile.username}
                    {userProfile.nickname ? ` · “${userProfile.nickname}”` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="min-h-[36px] min-w-[36px] rounded-lg text-[#4B5563] dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Appearance / Dark & Light Mode */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#6B7280] dark:text-slate-400">
              Appearance
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F8F8F6] dark:bg-slate-800 p-1 border border-[#0F2942]/10 dark:border-slate-700">
              {(
                [
                  { id: 'light', label: 'Light', Icon: Sun },
                  { id: 'dark', label: 'Dark', Icon: Moon },
                  { id: 'system', label: 'Auto', Icon: Monitor },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = themeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSetThemeMode(id)}
                    className={`min-h-[34px] rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-[#0F2942] dark:text-amber-300 shadow-2xs'
                        : 'text-[#6B7280] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chat History */}
          <div className="space-y-2 border-t border-[#0F2942]/10 dark:border-slate-800 pt-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#6B7280] dark:text-slate-400">
                Chat History ({activeChats.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  onResetChat();
                  onClose();
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0F2942] text-white text-[11px] font-semibold hover:bg-[#193B5E] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                New Chat
              </button>
            </div>

            <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
              {activeChats.map((chat) => {
                const isSelected = chat.id === activeSessionId;
                const count = chat.messageCount ?? chat.messages.length;
                return (
                  <div
                    key={chat.id}
                    className={`rounded-xl border transition-colors flex items-center gap-1 px-2 py-1.5 ${
                      isSelected
                        ? 'bg-[#0F2942]/8 dark:bg-amber-400/10 border-[#0F2942]/25 dark:border-amber-400/30'
                        : 'bg-white dark:bg-slate-900 border-transparent hover:bg-[#F8F8F6] dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(chat.id);
                        onClose();
                      }}
                      className="flex-1 min-w-0 text-left py-1 px-1 cursor-pointer"
                    >
                      <p
                        className={`text-xs truncate ${
                          isSelected
                            ? 'font-semibold text-[#0F2942] dark:text-amber-300'
                            : 'font-medium text-[#111827] dark:text-slate-200'
                        }`}
                      >
                        {chat.title}
                      </p>
                      <p className="text-[10px] text-[#6B7280] dark:text-slate-400 tabular-nums">
                        {count === 0
                          ? 'Empty chat'
                          : `${count} message${count === 1 ? '' : 's'}`}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onArchiveSession(chat.id)}
                      className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#0F2942] dark:hover:text-amber-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer shrink-0"
                      aria-label={`Archive ${chat.title}`}
                      title="Archive chat"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(chat.id)}
                      className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-red-600 dark:hover:text-red-400 hover:bg-white dark:hover:bg-slate-700 cursor-pointer shrink-0"
                      aria-label={`Delete ${chat.title}`}
                      title="Delete chat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Archived Chats Section */}
          <div className="border-t border-[#0F2942]/10 dark:border-slate-800 pt-3 space-y-2">
            <button
              type="button"
              onClick={() => setShowArchived((prev) => !prev)}
              className="w-full min-h-[36px] px-2 py-1 rounded-lg flex items-center justify-between text-xs font-semibold text-[#4B5563] dark:text-slate-300 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 cursor-pointer"
              aria-expanded={showArchived}
            >
              <span className="flex items-center gap-1.5">
                <Archive className="w-3.5 h-3.5 text-[#B8860B]" />
                Archived Chats ({archivedChats.length})
              </span>
              {showArchived ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {showArchived && (
              <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                {archivedChats.length === 0 ? (
                  <p className="text-[11px] text-[#6B7280] dark:text-slate-400 px-2 py-1.5">
                    No archived chats yet.
                  </p>
                ) : (
                  archivedChats.map((chat) => {
                    const count = chat.messageCount ?? chat.messages.length;
                    return (
                      <div
                        key={chat.id}
                        className="rounded-xl bg-[#F8F8F6] dark:bg-slate-800/60 border border-[#0F2942]/10 dark:border-slate-700 flex items-center gap-1 px-2 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSession(chat.id);
                            onClose();
                          }}
                          className="flex-1 min-w-0 text-left py-0.5 px-1 cursor-pointer"
                        >
                          <p className="text-xs font-medium text-[#374151] dark:text-slate-200 truncate">
                            {chat.title}
                          </p>
                          <p className="text-[10px] text-[#6B7280] dark:text-slate-400 tabular-nums">
                            {count} message{count === 1 ? '' : 's'}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onUnarchiveSession(chat.id)}
                          className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#0F2942] dark:text-amber-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer shrink-0"
                          aria-label={`Unarchive ${chat.title}`}
                          title="Restore to Chat History"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(chat.id)}
                          className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-red-600 dark:hover:text-red-400 hover:bg-white dark:hover:bg-slate-700 cursor-pointer shrink-0"
                          aria-label={`Delete archived ${chat.title}`}
                          title="Delete permanently"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Campus Tools & Extras */}
          <div className="space-y-1 border-t border-[#0F2942]/10 dark:border-slate-800 pt-3">
            <h3 className="text-xs font-semibold text-[#6B7280] dark:text-slate-400 mb-1">
              Campus Tools
            </h3>
            <button
              type="button"
              onClick={() => {
                onNavigateSection('map');
                onClose();
              }}
              className="w-full min-h-[40px] px-2.5 py-2 rounded-xl text-left text-xs font-medium text-[#111827] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#0F2942] dark:text-amber-400" />
                Interactive Campus Map
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigateSection('fresher');
                onClose();
              }}
              className="w-full min-h-[40px] px-2.5 py-2 rounded-xl text-left text-xs font-medium text-[#111827] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#0F2942] dark:text-amber-400" />
                Fresher&apos;s Guide &amp; Checklist
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigateSection('directory');
                onClose();
              }}
              className="w-full min-h-[40px] px-2.5 py-2 rounded-xl text-left text-xs font-medium text-[#111827] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0F2942] dark:text-amber-400" />
                Campus Directory
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigateSection('academics');
                onClose();
              }}
              className="w-full min-h-[40px] px-2.5 py-2 rounded-xl text-left text-xs font-medium text-[#111827] dark:text-slate-100 hover:bg-[#F8F8F6] dark:hover:bg-slate-800 transition-colors flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#0F2942] dark:text-amber-400" />
                5.0 GPA &amp; Academics
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 mt-4 border-t border-[#0F2942]/10 dark:border-slate-800 space-y-2">
          <PWAInstallButton />
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSupport('support-500');
              }}
              className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-[#C89B2B] hover:bg-[#B88D22] text-[#0F2942] text-xs font-bold shadow-xs ring-1 ring-[#0F2942]/10 flex items-center justify-center gap-2 cursor-pointer"
            >
              <HeartHandshake className="w-4 h-4" />
              Support ChatOAU
            </button>
            <p className="text-[11px] text-center text-[#6B7280] dark:text-slate-400 leading-tight">
              Help keep ChatOAU free &amp; running
            </p>
          </div>
        </div>
      </div>
      <div className="flex-1" onClick={onClose} />
    </div>
  );
}
