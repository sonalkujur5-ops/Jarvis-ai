import { useState } from "react";
import {
  Film,
  LayoutDashboard,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Check,
} from "lucide-react";
import type { Conversation, JarvisSettings, VoiceName, WorkspaceView } from "../types";
import { JarvisLogo } from "./JarvisLogo";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  settings: JarvisSettings;
  onUpdateSettings: (patch: Partial<JarvisSettings>) => void;
}

const VOICES: VoiceName[] = ["Kore", "Puck", "Zephyr", "Charon", "Fenrir"];

export function Sidebar({
  isOpen,
  onClose,
  activeView,
  onSelectView,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  settings,
  onUpdateSettings,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const filteredConversations = conversations.filter((conv) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if (conv.title.toLowerCase().includes(q)) return true;
    return conv.messages.some((m) => m.text.toLowerCase().includes(q));
  });

  const startRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitRename = () => {
    if (editingId && draftTitle.trim()) {
      onRenameConversation(editingId, draftTitle.trim());
    }
    setEditingId(null);
    setDraftTitle("");
  };

  const sidebarContent = (
    <aside className="flex h-full w-[280px] flex-col border-r border-white/8 bg-[#0D1016] text-slate-200 select-none">
      {/* Top Brand + New Chat */}
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <JarvisLogo size={26} />
          <span className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap">
            JARVIS AI
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            aria-label="New chat"
            title="New chat"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#141923] text-slate-200 transition-colors hover:border-sky-400/40 hover:bg-[#19202D] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Plus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white/8 hover:text-white lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Primary Workspace Navigation */}
      <nav className="px-3 pb-3 space-y-1 border-b border-white/8" aria-label="Workspace views">
        <button
          type="button"
          onClick={() => {
            onSelectView("chat");
            onClose();
          }}
          className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap ${
            activeView === "chat"
              ? "bg-sky-500/15 text-sky-300 border border-sky-400/25"
              : "text-slate-300 hover:bg-white/6 hover:text-white border border-transparent"
          }`}
        >
          <MessageSquare className="h-4 w-4 shrink-0" />
          <span>Assistant Chat</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectView("dashboard");
            onClose();
          }}
          className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap ${
            activeView === "dashboard"
              ? "bg-sky-500/15 text-sky-300 border border-sky-400/25"
              : "text-slate-300 hover:bg-white/6 hover:text-white border border-transparent"
          }`}
        >
          <LayoutDashboard className="h-4 w-4 shrink-0" />
          <span>Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectView("studio");
            onClose();
          }}
          className={`flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap ${
            activeView === "studio"
              ? "bg-sky-500/15 text-sky-300 border border-sky-400/25"
              : "text-slate-300 hover:bg-white/6 hover:text-white border border-transparent"
          }`}
        >
          <span className="flex items-center gap-3 truncate">
            <Film className="h-4 w-4 shrink-0" />
            <span className="truncate">Video & Cartoons</span>
          </span>
          <span className="text-[11px] text-slate-400 shrink-0">Soon</span>
        </button>
      </nav>

      {/* Search Conversations */}
      <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search conversations"
            className="h-11 w-full rounded-xl border border-white/8 bg-[#121620] pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto px-3 py-1 space-y-1">
        <div className="px-2 py-1 text-xs font-medium text-slate-500">
          Recent Conversations
        </div>

        {filteredConversations.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-slate-500">
            No matching conversations yet.
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isActive = conv.id === activeConversationId && activeView === "chat";
            const isEditing = editingId === conv.id;

            return (
              <div
                key={conv.id}
                className={`group flex min-h-[44px] items-center justify-between gap-1 rounded-xl px-2.5 transition-colors ${
                  isActive
                    ? "bg-[#171E2B] text-white"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-1 py-1">
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename();
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      autoFocus
                      className="h-9 flex-1 rounded-lg border border-sky-400/50 bg-[#0D1016] px-2 text-sm text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={commitRename}
                      aria-label="Save title"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-sky-400 hover:bg-white/8"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        onSelectView("chat");
                        onClose();
                      }}
                      className="flex flex-1 min-w-0 items-center py-2.5 text-left"
                    >
                      <span className="truncate text-sm">{conv.title}</span>
                    </button>
                    <div className="flex items-center shrink-0 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => startRename(conv)}
                        aria-label={`Rename ${conv.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteConversation(conv.id)}
                        aria-label={`Delete ${conv.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Voice & Audio Controls */}
      <div className="border-t border-white/8 p-3 space-y-2.5 pb-safe">
        <div className="flex items-center justify-between gap-2 px-1">
          <label htmlFor="jarvis-voice-select" className="text-xs text-slate-400 whitespace-nowrap">
            Assistant Voice
          </label>
          <select
            id="jarvis-voice-select"
            value={settings.voiceName}
            onChange={(e) => onUpdateSettings({ voiceName: e.target.value as VoiceName })}
            className="h-9 rounded-lg border border-white/10 bg-[#141923] px-2.5 text-xs text-slate-100 focus:border-sky-400/50 focus:outline-none"
          >
            {VOICES.map((voice) => (
              <option key={voice} value={voice}>
                {voice}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => onUpdateSettings({ autoSpeak: !settings.autoSpeak })}
          className="flex w-full min-h-[44px] items-center justify-between rounded-xl border border-white/8 bg-[#121620] px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-[#171D2A]"
        >
          <span className="flex items-center gap-2">
            {settings.autoSpeak ? (
              <Volume2 className="h-4 w-4 text-sky-400" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" />
            )}
            <span>Auto-Speak Replies</span>
          </span>
          <span className={settings.autoSpeak ? "text-sky-400" : "text-slate-500"}>
            {settings.autoSpeak ? "On" : "Off"}
          </span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Persistent Desktop / Landscape iPad Sidebar */}
      <div className="hidden lg:block h-full shrink-0">{sidebarContent}</div>

      {/* Mobile & Portrait iPad Slide-Over Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
