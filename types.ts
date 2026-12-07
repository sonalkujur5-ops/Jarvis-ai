export type LanguageMode = "auto" | "en" | "hi" | "hinglish";
export type ThinkingMode = "fast" | "deep";
export type WorkspaceView = "chat" | "dashboard" | "studio";
export type VoiceName = "Kore" | "Puck" | "Zephyr" | "Charon" | "Fenrir";
export type CartoonFormat = "2d-cartoon" | "3d-cartoon" | "ai-video";

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 without data: prefix
  previewUrl: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  languageHint?: LanguageMode;
  inputMethod?: "text" | "voice";
  attachments?: Attachment[];
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  languageMode: LanguageMode;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface StoryboardScene {
  sceneNumber: number;
  durationSec: number;
  cameraShot: string;
  action: string;
  dialogue: string;
  visualPrompt: string;
}

export interface StoryboardPlan {
  title: string;
  logline: string;
  visualStyle: string;
  characters: Array<{
    name: string;
    appearance: string;
  }>;
  scenes: StoryboardScene[];
}

export interface SavedStoryboard {
  id: string;
  format: CartoonFormat;
  language: LanguageMode;
  idea: string;
  createdAt: number;
  plan: StoryboardPlan;
}

export interface JarvisSettings {
  languageMode: LanguageMode;
  thinkingMode: ThinkingMode;
  voiceName: VoiceName;
  autoSpeak: boolean;
  voiceInputEngine: "auto" | "gemini" | "browser";
}

export interface JarvisStats {
  voiceInputsCount: number;
  ttsPlaysCount: number;
}
