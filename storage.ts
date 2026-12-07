import type {
  Conversation,
  JarvisSettings,
  JarvisStats,
  LanguageMode,
  SavedStoryboard,
} from "../types";

const CONVERSATIONS_KEY = "jarvis_ai_conversations_v1";
const ACTIVE_ID_KEY = "jarvis_ai_active_conversation_v1";
const SETTINGS_KEY = "jarvis_ai_settings_v1";
const STATS_KEY = "jarvis_ai_stats_v1";
const STORYBOARDS_KEY = "jarvis_ai_storyboards_v1";

export const DEFAULT_SETTINGS: JarvisSettings = {
  languageMode: "auto",
  thinkingMode: "fast",
  voiceName: "Kore",
  autoSpeak: false,
  voiceInputEngine: "auto",
};

export const DEFAULT_STATS: JarvisStats = {
  voiceInputsCount: 0,
  ttsPlaysCount: 0,
};

export function createNewConversation(languageMode: LanguageMode = "auto"): Conversation {
  const now = Date.now();
  return {
    id: `conv_${now}_${Math.random().toString(36).slice(2, 8)}`,
    title: languageMode === "hi" ? "नई बातचीत" : "New conversation",
    languageMode,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    // Strip heavy base64 attachments from older messages if quota approaches limit
    const serialized = JSON.stringify(conversations);
    localStorage.setItem(CONVERSATIONS_KEY, serialized);
  } catch {
    try {
      const stripped = conversations.map((c) => ({
        ...c,
        messages: c.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) => ({
            ...a,
            data: "",
            previewUrl: "",
          })),
        })),
      }));
      localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(stripped));
    } catch {
      // Ignore storage failures in private browsing
    }
  }
}

export function loadActiveConversationId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_ID_KEY);
  } catch {
    return null;
  }
}

export function saveActiveConversationId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_ID_KEY, id);
  } catch {
    // Ignore
  }
}

export function loadSettings(): JarvisSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: JarvisSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadStats(): JarvisStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveStats(stats: JarvisStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export function loadStoryboards(): SavedStoryboard[] {
  try {
    const raw = localStorage.getItem(STORYBOARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoryboards(boards: SavedStoryboard[]): void {
  try {
    localStorage.setItem(STORYBOARDS_KEY, JSON.stringify(boards));
  } catch {
    // Ignore
  }
}

export function containsDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

export function deriveConversationTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New conversation";
  return cleaned.length > 42 ? `${cleaned.slice(0, 42)}…` : cleaned;
}
