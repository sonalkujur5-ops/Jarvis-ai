import type { LanguageMode, VoiceName } from "../types";

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: {
        transcript: string;
      };
    };
  };
}

export function getBrowserSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/aac",
    "audio/ogg",
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Failed to read audio recording."));
    reader.readAsDataURL(blob);
  });
}

export async function transcribeWithGemini(
  audioBlob: Blob,
  mimeType: string,
  languageHint: LanguageMode
): Promise<string> {
  const audioBase64 = await blobToBase64(audioBlob);
  const res = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audioBase64,
      mimeType: mimeType || audioBlob.type || "audio/mp4",
      languageHint,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Transcription failed.");
  }
  return data.text || "";
}

export async function synthesizeSpeechUrl(
  text: string,
  language: LanguageMode,
  voiceName: VoiceName
): Promise<string> {
  const res = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language, voiceName }),
  });
  const data = await res.json();
  if (!res.ok || !data.audioBase64) {
    throw new Error(data.error || "Speech generation failed.");
  }

  const binary = atob(data.audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
  return URL.createObjectURL(blob);
}

export function speakWithBrowserFallback(text: string, language: LanguageMode): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      reject(new Error("Browser speech synthesis unavailable."));
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 1200));
    const hasDevanagari = /[\u0900-\u097F]/.test(text);
    utterance.lang = language === "hi" || hasDevanagari ? "hi-IN" : "en-IN";
    utterance.rate = 1.0;
    utterance.onend = () => resolve();
    utterance.onerror = () => reject(new Error("Speech playback interrupted."));
    window.speechSynthesis.speak(utterance);
  });
}
