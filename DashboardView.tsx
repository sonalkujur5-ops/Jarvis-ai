import { ArrowRight, Film, MessageSquare, Mic, Plus, Trash2, Volume2 } from "lucide-react";
import type { Conversation, JarvisStats, LanguageMode, SavedStoryboard, WorkspaceView } from "../types";
import { containsDevanagari } from "../utils/storage";

interface DashboardViewProps {
  conversations: Conversation[];
  storyboards: SavedStoryboard[];
  stats: JarvisStats;
  onLaunchPrompt: (prompt: string, language: LanguageMode) => void;
  onOpenConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onNavigateView: (view: WorkspaceView) => void;
}

const QUICK_LAUNCHERS: Array<{
  title: string;
  desc: string;
  language: LanguageMode;
  prompt: string;
}> = [
  {
    title: "हिन्दी अनुवाद और लेखन",
    desc: "Translate English paragraphs into natural Hindi or draft formal Hindi letters.",
    language: "hi",
    prompt: "कृपया मुझे एक औपचारिक हिन्दी ईमेल का प्रारूप लिखकर दें जिसमें टीम की मीटिंग का समय तय किया जाए।",
  },
  {
    title: "Daily iPad Study & Task Plan",
    desc: "Organize today's priorities into focused time blocks with breaks.",
    language: "en",
    prompt: "Help me plan a focused 4-hour study and work schedule for today with short breaks.",
  },
  {
    title: "Hinglish Conversation Practice",
    desc: "Learn complex topics in friendly Hinglish without jargon.",
    language: "hinglish",
    prompt: "Mujhe stock market aur mutual funds ka basic difference Hinglish mein samjhao.",
  },
  {
    title: "Code Review & Explanation",
    desc: "Paste or describe code to get clean improvements and explanations.",
    language: "en",
    prompt: "Show me best practices for managing state cleanly in modern React applications.",
  },
];

export function DashboardView({
  conversations,
  storyboards,
  stats,
  onLaunchPrompt,
  onOpenConversation,
  onDeleteConversation,
  onNavigateView,
}: DashboardViewProps) {
  const allMessages = conversations.flatMap((c) => c.messages);
  const userMessages = allMessages.filter((m) => m.role === "user");
  const hindiCount = allMessages.filter((m) => containsDevanagari(m.text)).length;
  const activeThreads = conversations.filter((c) => c.messages.length > 0);

  return (
    <div className="flex-1 overflow-y-auto bg-[#090B0F] px-4 sm:px-8 py-6 pb-safe">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/8 pb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              JARVIS Workspace Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Your bilingual conversations, voice activity, and creative storyboards in one place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onLaunchPrompt("", "hi")}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/12 bg-[#121620] px-4 text-sm font-medium text-slate-100 transition-colors hover:border-sky-400/40 hover:bg-[#171D2A] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 text-sky-400" />
              <span>New Hindi Chat</span>
            </button>
            <button
              type="button"
              onClick={() => onLaunchPrompt("", "en")}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>New English Chat</span>
            </button>
          </div>
        </div>

        {/* 4-Column Real Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-white/8 bg-[#11151D] p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-400">Active Conversations</div>
            <div className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-white tabular-nums">
              {activeThreads.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">Saved on this device</div>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#11151D] p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-400">Total Messages</div>
            <div className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-white tabular-nums">
              {allMessages.length}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {userMessages.length} prompts sent
            </div>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#11151D] p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-400">Hindi Messages</div>
            <div className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-sky-300 tabular-nums">
              {hindiCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">Devanagari script turns</div>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#11151D] p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-400">Voice Actions</div>
            <div className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-white tabular-nums">
              {stats.voiceInputsCount + stats.ttsPlaysCount}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Mic className="h-3 w-3" /> {stats.voiceInputsCount}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Volume2 className="h-3 w-3" /> {stats.ttsPlaysCount}
              </span>
            </div>
          </div>
        </div>

        {/* Two-Column Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Quick Launch Templates */}
          <div className="lg:col-span-6 flex flex-col rounded-2xl border border-white/8 bg-[#11151D] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                Bilingual Quick Starters
              </h2>
              <span className="text-xs text-slate-500">Tap to start</span>
            </div>
            <div className="space-y-2.5 flex-1">
              {QUICK_LAUNCHERS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onLaunchPrompt(item.prompt, item.language)}
                  className="group flex w-full min-h-[68px] items-center justify-between gap-4 rounded-xl border border-white/8 bg-[#151A24] p-3.5 text-left transition-colors hover:border-sky-400/35 hover:bg-[#19202D]"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white group-hover:text-sky-300 transition-colors">
                      {item.title}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400 line-clamp-2">{item.desc}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-sky-300 transition-colors" />
                </button>
              ))}
            </div>
          </div>

          {/* Recent History & Storyboards */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            <div className="flex-1 rounded-2xl border border-white/8 bg-[#11151D] p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">
                  Recent Threads
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateView("chat")}
                  className="text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  Open Chat
                </button>
              </div>

              {activeThreads.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 py-10 text-center">
                  <MessageSquare className="mx-auto h-6 w-6 text-slate-500" />
                  <p className="mt-2 text-sm text-slate-400">No conversations yet.</p>
                  <button
                    type="button"
                    onClick={() => onLaunchPrompt("", "auto")}
                    className="mt-3 inline-flex min-h-[40px] items-center rounded-xl bg-sky-500 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                  >
                    Start First Conversation
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-white/8">
                  {activeThreads.slice(0, 5).map((conv) => (
                    <div
                      key={conv.id}
                      className="flex min-h-[56px] items-center justify-between gap-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenConversation(conv.id)}
                        className="min-w-0 flex-1 text-left py-1 hover:text-sky-300 transition-colors"
                      >
                        <div className="truncate text-sm font-medium text-slate-100">
                          {conv.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                          <span>{conv.messages.length} messages</span>
                          <span aria-hidden="true">·</span>
                          <span>{new Date(conv.updatedAt).toLocaleDateString()}</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteConversation(conv.id)}
                        aria-label={`Delete ${conv.title}`}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Future Studio Preview Card */}
            <div className="rounded-2xl border border-white/8 bg-[#11151D] p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-sky-400">Upcoming Module</div>
                  <h3 className="mt-1 font-display text-lg font-semibold text-white">
                    Video & 2D/3D Cartoon Studio
                  </h3>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    Video rendering and 2D/3D cartoon animation are planned future features. You can already draft free AI storyboards and scripts today ({storyboards.length} saved).
                  </p>
                </div>
                <Film className="h-6 w-6 shrink-0 text-slate-400" />
              </div>
              <button
                type="button"
                onClick={() => onNavigateView("studio")}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/12 bg-[#161C28] px-4 text-xs font-medium text-white hover:border-sky-400/40"
              >
                <span>Open Storyboard Planner</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
