import { useEffect, useMemo, useRef, useState } from "react";
import { Menu, Plus } from "lucide-react";
import { ChatView } from "./components/ChatView";
import { DashboardView } from "./components/DashboardView";
import { Sidebar } from "./components/Sidebar";
import { StudioView } from "./components/StudioView";
import type {
  Attachment,
  ChatMessage,
  Conversation,
  JarvisSettings,
  JarvisStats,
  LanguageMode,
  SavedStoryboard,
  WorkspaceView,
} from "./types";
import {
  createNewConversation,
  deriveConversationTitle,
  loadActiveConversationId,
  loadConversations,
  loadSettings,
  loadStats,
  loadStoryboards,
  saveActiveConversationId,
  saveConversations,
  saveSettings,
  saveStats,
  saveStoryboards,
} from "./utils/storage";

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const loaded = loadConversations();
    return loaded.length > 0 ? loaded : [createNewConversation("auto")];
  });

  const [activeConversationId, setActiveConversationId] = useState<string>(() => {
    const savedId = loadActiveConversationId();
    const loaded = loadConversations();
    if (savedId && loaded.some((c) => c.id === savedId)) {
      return savedId;
    }
    return loaded[0]?.id ?? "";
  });

  const [settings, setSettings] = useState<JarvisSettings>(() => loadSettings());
  const [stats, setStats] = useState<JarvisStats>(() => loadStats());
  const [storyboards, setStoryboards] = useState<SavedStoryboard[]>(() => loadStoryboards());
  const [activeView, setActiveView] = useState<WorkspaceView>("chat");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Sync activeConversationId if deleted or initial empty
  useEffect(() => {
    if (!conversations.some((c) => c.id === activeConversationId)) {
      const fallback = conversations[0] ?? createNewConversation(settings.languageMode);
      if (conversations.length === 0) {
        setConversations([fallback]);
      }
      setActiveConversationId(fallback.id);
    }
  }, [conversations, activeConversationId, settings.languageMode]);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    if (activeConversationId) {
      saveActiveConversationId(activeConversationId);
    }
  }, [activeConversationId]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveStats(stats);
  }, [stats]);

  useEffect(() => {
    saveStoryboards(storyboards);
  }, [storyboards]);

  const activeConversation = useMemo(() => {
    return (
      conversations.find((c) => c.id === activeConversationId) ??
      conversations[0] ??
      createNewConversation(settings.languageMode)
    );
  }, [conversations, activeConversationId, settings.languageMode]);

  function handleUpdateSettings(patch: Partial<JarvisSettings>) {
    setSettings((prev) => ({ ...prev, ...patch }));
  }

  function handleNewChat(languageOverride?: LanguageMode) {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    const lang = languageOverride ?? settings.languageMode;
    if (languageOverride) {
      handleUpdateSettings({ languageMode: languageOverride });
    }
    const fresh = createNewConversation(lang);
    setConversations((prev) => [fresh, ...prev]);
    setActiveConversationId(fresh.id);
    setActiveView("chat");
  }

  function handleRenameConversation(id: string, title: string) {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title, updatedAt: Date.now() } : c))
    );
  }

  function handleDeleteConversation(id: string) {
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewConversation(settings.languageMode);
        setActiveConversationId(fresh.id);
        return [fresh];
      }
      if (id === activeConversationId) {
        setActiveConversationId(remaining[0].id);
      }
      return remaining;
    });
  }

  async function streamResponseForConversation(
    convId: string,
    historyForRequest: ChatMessage[],
    assistantMessageId: string,
    languageOverride?: LanguageMode
  ) {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          languageMode: languageOverride ?? settings.languageMode,
          thinkingMode: settings.thinkingMode,
          messages: historyForRequest.map((m) => ({
            role: m.role,
            text: m.text,
            attachments: m.attachments?.map((a) => ({
              mimeType: a.mimeType,
              data: a.data,
            })),
          })),
        }),
      });

      if (!response.ok || !response.body) {
        const errText = await response.text();
        throw new Error(errText || "Failed to connect to JARVIS AI.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const block of lines) {
          const dataLine = block
            .split("\n")
            .find((line) => line.startsWith("data: "));
          if (!dataLine) continue;

          try {
            const payload = JSON.parse(dataLine.slice(6));
            if (payload.type === "chunk" && typeof payload.text === "string") {
              setConversations((prev) =>
                prev.map((c) => {
                  if (c.id !== convId) return c;
                  return {
                    ...c,
                    updatedAt: Date.now(),
                    messages: c.messages.map((m) =>
                      m.id === assistantMessageId
                        ? { ...m, text: m.text + payload.text }
                        : m
                    ),
                  };
                })
              );
            } else if (payload.type === "error") {
              setConversations((prev) =>
                prev.map((c) => {
                  if (c.id !== convId) return c;
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMessageId
                        ? { ...m, error: payload.error || "Unable to complete response." }
                        : m
                    ),
                  };
                })
              );
            }
          } catch {
            // Skip malformed SSE frame
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        const message = err instanceof Error ? err.message : "Network connection failed.";
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c;
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === assistantMessageId ? { ...m, error: message } : m
              ),
            };
          })
        );
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  }

  async function handleSendMessage(
    text: string,
    attachments: Attachment[],
    inputMethod: "text" | "voice",
    targetConvId?: string,
    languageOverride?: LanguageMode
  ) {
    const convId = targetConvId ?? activeConversation.id;
    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `msg_u_${now}_${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      text,
      createdAt: now,
      inputMethod,
      attachments: attachments.length > 0 ? attachments : undefined,
    };
    const assistantMsg: ChatMessage = {
      id: `msg_a_${now + 1}_${Math.random().toString(36).slice(2, 6)}`,
      role: "assistant",
      text: "",
      createdAt: now + 1,
    };

    let updatedHistory: ChatMessage[] = [];
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c;
        const isFirstMessage = c.messages.length === 0;
        updatedHistory = [...c.messages, userMsg];
        return {
          ...c,
          title: isFirstMessage ? deriveConversationTitle(text) : c.title,
          updatedAt: now,
          messages: [...updatedHistory, assistantMsg],
        };
      })
    );

    if (updatedHistory.length === 0) {
      updatedHistory = [userMsg];
    }

    await streamResponseForConversation(convId, updatedHistory, assistantMsg.id, languageOverride);
  }

  function handleStopStreaming() {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
  }

  async function handleRegenerateLast() {
    if (isStreaming) return;
    const msgs = activeConversation.messages;
    if (msgs.length === 0) return;

    const lastMsg = msgs[msgs.length - 1];
    const baseHistory = lastMsg.role === "assistant" ? msgs.slice(0, -1) : msgs;
    if (baseHistory.length === 0) return;

    const newAssistantId = `msg_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const freshAssistant: ChatMessage = {
      id: newAssistantId,
      role: "assistant",
      text: "",
      createdAt: Date.now(),
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, updatedAt: Date.now(), messages: [...baseHistory, freshAssistant] }
          : c
      )
    );

    await streamResponseForConversation(activeConversation.id, baseHistory, newAssistantId);
  }

  function handleLaunchFromDashboardOrStudio(prompt: string, language: LanguageMode) {
    const fresh = createNewConversation(language);
    setConversations((prev) => [fresh, ...prev]);
    setActiveConversationId(fresh.id);
    handleUpdateSettings({ languageMode: language });
    setActiveView("chat");
    if (prompt.trim()) {
      setTimeout(() => {
        void handleSendMessage(prompt, [], "text", fresh.id, language);
      }, 30);
    }
  }

  const headerTitle =
    activeView === "dashboard"
      ? "Dashboard"
      : activeView === "studio"
      ? "Video & Cartoons"
      : activeConversation.title;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#090B0F] text-slate-100">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeView={activeView}
        onSelectView={setActiveView}
        conversations={conversations}
        activeConversationId={activeConversation.id}
        onSelectConversation={(id) => {
          setActiveConversationId(id);
          setActiveView("chat");
        }}
        onNewChat={() => handleNewChat()}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
      />

      {/* Main Content Shell */}
      <div className="flex flex-1 min-w-0 flex-col h-full">
        {/* Compact 3-Zone Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/8 bg-[#090B0F]/90 px-4 sm:px-6 pt-safe backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation sidebar"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/8 hover:text-white lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-display text-base font-semibold text-white truncate">
              {headerTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleNewChat()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#121620] px-3.5 text-xs font-medium text-slate-100 transition-colors hover:border-sky-400/40 hover:bg-[#181E2B] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 text-sky-400" />
              <span>New Chat</span>
            </button>
          </div>
        </header>

        {/* Active Workspace View */}
        {activeView === "chat" && (
          <ChatView
            conversation={activeConversation}
            settings={settings}
            isStreaming={isStreaming}
            onUpdateSettings={handleUpdateSettings}
            onSendMessage={(text, attachments, method) =>
              handleSendMessage(text, attachments, method)
            }
            onStopStreaming={handleStopStreaming}
            onRegenerateLast={() => void handleRegenerateLast()}
            onRecordVoiceStat={() =>
              setStats((prev) => ({
                ...prev,
                voiceInputsCount: prev.voiceInputsCount + 1,
              }))
            }
            onRecordTtsStat={() =>
              setStats((prev) => ({
                ...prev,
                ttsPlaysCount: prev.ttsPlaysCount + 1,
              }))
            }
          />
        )}

        {activeView === "dashboard" && (
          <DashboardView
            conversations={conversations}
            storyboards={storyboards}
            stats={stats}
            onLaunchPrompt={handleLaunchFromDashboardOrStudio}
            onOpenConversation={(id) => {
              setActiveConversationId(id);
              setActiveView("chat");
            }}
            onDeleteConversation={handleDeleteConversation}
            onNavigateView={setActiveView}
          />
        )}

        {activeView === "studio" && (
          <StudioView
            storyboards={storyboards}
            defaultLanguage={settings.languageMode}
            onSaveStoryboard={(board) =>
              setStoryboards((prev) => [board, ...prev].slice(0, 20))
            }
            onDeleteStoryboard={(id) =>
              setStoryboards((prev) => prev.filter((item) => item.id !== id))
            }
            onSendToChat={(prompt) =>
              handleLaunchFromDashboardOrStudio(prompt, settings.languageMode)
            }
          />
        )}
      </div>
    </div>
  );
}
