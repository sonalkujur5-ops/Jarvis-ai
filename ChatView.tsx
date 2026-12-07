import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Mic,
  RefreshCw,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type {
  Attachment,
  ChatMessage,
  Conversation,
  JarvisSettings,
  LanguageMode,
  ThinkingMode,
} from "../types";
import {
  getBrowserSpeechRecognition,
  pickSupportedAudioMimeType,
  speakWithBrowserFallback,
  synthesizeSpeechUrl,
  transcribeWithGemini,
  type SpeechRecognitionLike,
} from "../utils/voice";
import { JarvisLogo } from "./JarvisLogo";
import { MarkdownMessage } from "./MarkdownMessage";

interface ChatViewProps {
  conversation: Conversation;
  settings: JarvisSettings;
  isStreaming: boolean;
  onUpdateSettings: (patch: Partial<JarvisSettings>) => void;
  onSendMessage: (
    text: string,
    attachments: Attachment[],
    inputMethod: "text" | "voice"
  ) => Promise<void>;
  onStopStreaming: () => void;
  onRegenerateLast: () => void;
  onRecordVoiceStat: () => void;
  onRecordTtsStat: () => void;
}

const STARTER_PROMPTS: Array<{
  title: string;
  subtitle: string;
  prompt: string;
  langLabel: string;
}> = [
  {
    title: "हिन्दी में समझाएं",
    subtitle: "सरल भाषा और उदाहरणों के साथ",
    prompt: "कृपया समझाएं कि आर्टिफिशियल इंटेलिजेंस (AI) रोज़मर्रा के काम कैसे आसान बनाता है? 5 आसान बिंदु हिन्दी में दें।",
    langLabel: "Hindi",
  },
  {
    title: "Bilingual Email & Reply",
    subtitle: "Draft professional messages fast",
    prompt: "Help me write a polite project update email to my team in English, plus a short summary in Hindi.",
    langLabel: "English + Hindi",
  },
  {
    title: "Code & Debugging Helper",
    subtitle: "React, JavaScript, Python & logic",
    prompt: "Create a clean JavaScript debounced search hook in React and explain how each line works.",
    langLabel: "English",
  },
  {
    title: "Hinglish Study Coach",
    subtitle: "Practice & clear doubts naturally",
    prompt: "Mujhe Newton ke teenon laws Hinglish mein real-life examples ke saath samjhao.",
    langLabel: "Hinglish",
  },
];

export function ChatView({
  conversation,
  settings,
  isStreaming,
  onUpdateSettings,
  onSendMessage,
  onStopStreaming,
  onRegenerateLast,
  onRecordVoiceStat,
  onRecordTtsStat,
}: ChatViewProps) {
  const [inputText, setInputText] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Voice Input state
  const [recordingMode, setRecordingMode] = useState<"idle" | "browser" | "audio" | "transcribing">("idle");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [audioLevels, setAudioLevels] = useState<number[]>([0.2, 0.35, 0.25, 0.4, 0.3]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const analyserRafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);
  const lastSpokenMessageIdRef = useRef<string | null>(null);

  // Auto-scroll on new messages or streaming chunks
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [conversation.messages.length, conversation.messages[conversation.messages.length - 1]?.text]);

  // Auto-resize composer textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 168)}px`;
  }, [inputText]);

  // Cleanup microphone & audio on unmount
  useEffect(() => {
    return () => {
      stopAllAudioPlayback();
      cleanupMediaRecording();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  // Auto-speak newest assistant message when streaming completes
  useEffect(() => {
    if (!settings.autoSpeak || isStreaming) return;
    const last = conversation.messages[conversation.messages.length - 1];
    if (
      last &&
      last.role === "assistant" &&
      last.text.trim() &&
      !last.error &&
      last.id !== lastSpokenMessageIdRef.current
    ) {
      lastSpokenMessageIdRef.current = last.id;
      void handleSpeakMessage(last);
    }
  }, [isStreaming, conversation.messages, settings.autoSpeak]);

  function stopAllAudioPlayback() {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }

  function cleanupMediaRecording() {
    if (analyserRafRef.current) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }

  async function handleSpeakMessage(msg: ChatMessage) {
    if (speakingId === msg.id) {
      stopAllAudioPlayback();
      return;
    }

    stopAllAudioPlayback();
    setTtsLoadingId(msg.id);
    setVoiceError(null);

    try {
      const audioUrl = await synthesizeSpeechUrl(
        msg.text,
        settings.languageMode,
        settings.voiceName
      );
      activeAudioUrlRef.current = audioUrl;
      const audio = new Audio(audioUrl);
      activeAudioRef.current = audio;

      audio.onended = () => {
        setSpeakingId(null);
        if (activeAudioUrlRef.current) {
          URL.revokeObjectURL(activeAudioUrlRef.current);
          activeAudioUrlRef.current = null;
        }
      };
      audio.onerror = async () => {
        setSpeakingId(null);
        await speakWithBrowserFallback(msg.text, settings.languageMode).catch(() => {});
      };

      setTtsLoadingId(null);
      setSpeakingId(msg.id);
      onRecordTtsStat();
      await audio.play();
    } catch {
      setTtsLoadingId(null);
      // Graceful fallback to native iPad/Android speechSynthesis
      try {
        setSpeakingId(msg.id);
        onRecordTtsStat();
        await speakWithBrowserFallback(msg.text, settings.languageMode);
        setSpeakingId(null);
      } catch (err) {
        setSpeakingId(null);
        setVoiceError(err instanceof Error ? err.message : "Could not play audio.");
      }
    }
  }

  async function startAudioRecorderFallback() {
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVoiceError("Microphone recording is unavailable in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Audio visualizer levels
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 32;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(dataArray);
          const bars = [0, 1, 2, 3, 4].map((i) => {
            const val = dataArray[i * 2] || 0;
            return Math.max(0.18, Math.min(1, val / 170));
          });
          setAudioLevels(bars);
          analyserRafRef.current = requestAnimationFrame(tick);
        };
        tick();
      }

      const preferredMime = pickSupportedAudioMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || preferredMime || "audio/mp4";
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        cleanupMediaRecording();

        if (blob.size < 250) {
          setRecordingMode("idle");
          return;
        }

        setRecordingMode("transcribing");
        try {
          const transcript = await transcribeWithGemini(blob, finalMime, settings.languageMode);
          if (transcript) {
            setInputText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
            onRecordVoiceStat();
          } else {
            setVoiceError("Could not detect clear speech. Please try speaking closer to your iPad mic.");
          }
        } catch (err) {
          setVoiceError(err instanceof Error ? err.message : "Voice transcription failed.");
        } finally {
          setRecordingMode("idle");
        }
      };

      recorder.start();
      setRecordingMode("audio");
    } catch (err) {
      cleanupMediaRecording();
      setRecordingMode("idle");
      setVoiceError(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission was denied. Allow microphone access in iPad Safari settings."
          : "Unable to access microphone."
      );
    }
  }

  function startVoiceInput() {
    setVoiceError(null);
    if (recordingMode !== "idle") {
      stopVoiceInput();
      return;
    }

    // If user prefers Gemini high-accuracy audio recorder OR browser SpeechRecognition is unavailable,
    // use MediaRecorder + Gemini Transcribe (best cross-iPad reliability for Hindi + English!)
    const Recognition = getBrowserSpeechRecognition();
    if (settings.voiceInputEngine === "gemini" || !Recognition) {
      void startAudioRecorderFallback();
      return;
    }

    // Live Web Speech API with automatic Gemini recorder fallback on error
    try {
      const recognition = new Recognition();
      recognitionRef.current = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang =
        settings.languageMode === "hi"
          ? "hi-IN"
          : settings.languageMode === "en"
          ? "en-US"
          : "en-IN";

      let receivedAnyResult = false;
      recognition.onresult = (event) => {
        receivedAnyResult = true;
        let finalPart = "";
        let interimPart = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0]?.transcript ?? "";
          if (event.results[i].isFinal) {
            finalPart += chunk;
          } else {
            interimPart += chunk;
          }
        }
        if (finalPart.trim()) {
          setInputText((prev) => (prev.trim() ? `${prev.trim()} ${finalPart.trim()}` : finalPart.trim()));
          onRecordVoiceStat();
        }
        setInterimTranscript(interimPart);
      };

      recognition.onerror = (ev) => {
        setInterimTranscript("");
        recognitionRef.current = null;
        // On iPad Safari/embedded webviews, webkitSpeechRecognition often throws not-allowed or service-not-allowed
        if (!receivedAnyResult && (ev.error === "service-not-allowed" || ev.error === "not-allowed" || ev.error === "network")) {
          setRecordingMode("idle");
          void startAudioRecorderFallback();
        } else {
          setRecordingMode("idle");
          setVoiceError("Voice dictation stopped. Tap mic again to record audio.");
        }
      };

      recognition.onend = () => {
        setInterimTranscript("");
        setRecordingMode((curr) => (curr === "browser" ? "idle" : curr));
        recognitionRef.current = null;
      };

      recognition.start();
      setRecordingMode("browser");
    } catch {
      void startAudioRecorderFallback();
    }
  }

  function stopVoiceInput() {
    if (recordingMode === "browser" && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      setInterimTranscript("");
      setRecordingMode("idle");
    } else if (recordingMode === "audio" && mediaRecorderRef.current) {
      if (mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    }
  }

  function cancelVoiceInput() {
    if (recordingMode === "browser" && recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      setInterimTranscript("");
      setRecordingMode("idle");
    } else if (recordingMode === "audio" && mediaRecorderRef.current) {
      audioChunksRef.current = [];
      mediaRecorderRef.current.onstop = () => {
        cleanupMediaRecording();
        setRecordingMode("idle");
      };
      if (mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    files.slice(0, 3).forEach((file) => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        const base64 = result.includes(",") ? result.split(",")[1] : "";
        if (!base64) return;
        setAttachments((prev) => [
          ...prev.slice(0, 2),
          {
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType: file.type,
            data: base64,
            previewUrl: result,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  }

  async function submitPrompt(promptOverride?: string, method: "text" | "voice" = "text") {
    const textToSend = (promptOverride ?? inputText).trim();
    if ((!textToSend && attachments.length === 0) || isStreaming) return;

    const currentAttachments = [...attachments];
    if (!promptOverride) {
      setInputText("");
      setAttachments([]);
    }
    await onSendMessage(textToSend || "Describe this image.", currentAttachments, method);
  }

  async function handleCopyMessage(msg: ChatMessage) {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore
    }
  }

  const languageOptions: Array<{ value: LanguageMode; label: string }> = [
    { value: "auto", label: "Auto" },
    { value: "en", label: "English" },
    { value: "hi", label: "हिन्दी" },
    { value: "hinglish", label: "Hinglish" },
  ];

  const thinkingOptions: Array<{ value: ThinkingMode; label: string }> = [
    { value: "fast", label: "Fast" },
    { value: "deep", label: "Deep" },
  ];

  return (
    <div className="flex flex-1 flex-col min-h-0 bg-[#090B0F]">
      {/* Scrollable Conversation Area */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 sm:px-6 pt-4 pb-6">
        {conversation.messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-3xl flex-col justify-center py-8">
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-[#121620]">
                <JarvisLogo size={32} />
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
                How can JARVIS help you today?
              </h1>
              <p className="mt-2 text-sm sm:text-base text-slate-400">
                हिन्दी, English या Hinglish में बात करें — लिखकर या बोलकर।
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => void submitPrompt(item.prompt, "text")}
                  className="group flex flex-col justify-between rounded-2xl border border-white/8 bg-[#11151D] p-4 text-left transition-colors hover:border-sky-400/35 hover:bg-[#151B26] min-h-[100px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  <div>
                    <div className="text-sm font-semibold text-white group-hover:text-sky-300 transition-colors">
                      {item.title}
                    </div>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">{item.subtitle}</p>
                  </div>
                  <div className="mt-3 text-[11px] text-slate-500">
                    {item.langLabel}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6">
            {conversation.messages.map((msg, index) => {
              const isLast = index === conversation.messages.length - 1;
              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="flex flex-col items-end">
                    <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl border border-white/10 bg-[#151B26] px-4 py-3 text-[15px] text-slate-100">
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mb-2.5 flex flex-wrap gap-2">
                          {msg.attachments.map((att) =>
                            att.previewUrl ? (
                              <img
                                key={att.id}
                                src={att.previewUrl}
                                alt={att.name}
                                className="h-28 w-28 rounded-xl border border-white/10 object-cover"
                              />
                            ) : (
                              <div
                                key={att.id}
                                className="rounded-lg border border-white/10 bg-[#0D1016] px-2.5 py-1.5 text-xs text-slate-400"
                              >
                                {att.name}
                              </div>
                            )
                          )}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500 px-1 tabular-nums">
                      <span>{msg.inputMethod === "voice" ? "Voice" : "Text"}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex items-start gap-3 sm:gap-4">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#121620]">
                    <JarvisLogo size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    {msg.error ? (
                      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                        {msg.error}
                      </div>
                    ) : msg.text ? (
                      <MarkdownMessage content={msg.text} />
                    ) : (
                      <div className="flex items-center gap-2 py-2 text-sm text-slate-400">
                        <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                        <span>Thinking…</span>
                      </div>
                    )}

                    {/* Action Row */}
                    {msg.text && !(isLast && isStreaming) && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(msg)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs text-slate-400 transition-colors hover:bg-white/6 hover:text-slate-100 whitespace-nowrap"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-sky-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSpeakMessage(msg)}
                          disabled={ttsLoadingId === msg.id}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs transition-colors whitespace-nowrap ${
                            speakingId === msg.id
                              ? "bg-sky-500/15 text-sky-300"
                              : "text-slate-400 hover:bg-white/6 hover:text-slate-100"
                          }`}
                        >
                          {ttsLoadingId === msg.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                          ) : speakingId === msg.id ? (
                            <Square className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {ttsLoadingId === msg.id
                              ? "Loading audio"
                              : speakingId === msg.id
                              ? "Stop"
                              : "Listen"}
                          </span>
                        </button>

                        {isLast && (
                          <button
                            type="button"
                            onClick={onRegenerateLast}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs text-slate-400 transition-colors hover:bg-white/6 hover:text-slate-100 whitespace-nowrap"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Composer Dock */}
      <div className="border-t border-white/8 bg-[#090B0F]/95 px-3 sm:px-6 pt-3 pb-safe backdrop-blur-md">
        <div className="mx-auto max-w-3xl space-y-2.5">
          {/* Controls Strip: Language & Reasoning + Voice Mode */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-white/8 bg-[#11151D] p-1">
              {languageOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ languageMode: opt.value })}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settings.languageMode === opt.value
                      ? "bg-[#1C2433] text-sky-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-white/8 bg-[#11151D] p-1">
                {thinkingOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ thinkingMode: opt.value })}
                    className={`min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      settings.thinkingMode === opt.value
                        ? "bg-[#1C2433] text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    voiceInputEngine:
                      settings.voiceInputEngine === "gemini" ? "auto" : "gemini",
                  })
                }
                title="Switch voice dictation engine"
                className="min-h-[38px] rounded-xl border border-white/8 bg-[#11151D] px-3 text-xs text-slate-300 transition-colors hover:border-white/15 hover:text-white whitespace-nowrap shrink-0"
              >
                Mic: {settings.voiceInputEngine === "gemini" ? "HD Audio" : "Auto"}
              </button>
            </div>
          </div>

          {/* Voice Error Alert */}
          {voiceError && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <span>{voiceError}</span>
              <button
                type="button"
                onClick={() => setVoiceError(null)}
                aria-label="Dismiss voice notice"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Active Voice Recording Bar */}
          {recordingMode !== "idle" && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-[#121926] px-4 py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                {recordingMode === "transcribing" ? (
                  <Loader2 className="h-4 w-4 animate-spin text-sky-400 shrink-0" />
                ) : (
                  <div className="flex h-5 items-end gap-1 shrink-0" aria-hidden="true">
                    {audioLevels.map((lvl, idx) => (
                      <span
                        key={idx}
                        className="w-1 rounded-full bg-sky-400 transition-transform duration-100"
                        style={{ height: `${Math.round(lvl * 18)}px` }}
                      />
                    ))}
                  </div>
                )}
                <span className="truncate text-xs sm:text-sm text-sky-100">
                  {recordingMode === "transcribing"
                    ? "Transcribing Hindi / English speech…"
                    : recordingMode === "browser"
                    ? interimTranscript || "Listening… speak in Hindi or English"
                    : "Recording audio… tap Done when finished speaking"}
                </span>
              </div>
              {recordingMode !== "transcribing" && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={cancelVoiceInput}
                    className="min-h-[36px] rounded-lg px-2.5 text-xs text-slate-300 hover:bg-white/8"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={stopVoiceInput}
                    className="min-h-[36px] rounded-lg bg-sky-500 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Image Attachment Previews */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div key={att.id} className="relative">
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="h-16 w-16 rounded-xl border border-white/15 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                    }
                    aria-label={`Remove ${att.name}`}
                    className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#1C2433] text-slate-200 border border-white/15 hover:bg-rose-600 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Main Input Pill Box */}
          <div className="flex items-end gap-2 rounded-2xl border border-white/12 bg-[#121620] p-2 focus-within:border-sky-400/50 transition-colors">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach image"
              title="Attach image"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <ImagePlus className="h-5 w-5" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  // On hardware keyboards (iPad Magic Keyboard / Desktop), Enter sends
                  if (window.matchMedia("(pointer: fine)").matches) {
                    e.preventDefault();
                    void submitPrompt();
                  }
                }
              }}
              placeholder={
                settings.languageMode === "hi"
                  ? "JARVIS से हिन्दी में पूछें या बोलें..."
                  : "Message JARVIS in English or हिन्दी..."
              }
              aria-label="Message input"
              className="max-h-[168px] min-h-[44px] flex-1 resize-none bg-transparent py-2.5 text-[15px] leading-relaxed text-white placeholder:text-slate-500 focus:outline-none"
            />

            <button
              type="button"
              onClick={startVoiceInput}
              aria-label={recordingMode === "idle" ? "Voice input" : "Stop voice input"}
              title="Voice input (Hindi & English)"
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                recordingMode !== "idle"
                  ? "bg-sky-500 text-slate-950"
                  : "text-slate-300 hover:bg-white/8 hover:text-white"
              }`}
            >
              <Mic className="h-5 w-5" />
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStopStreaming}
                aria-label="Stop response"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-950 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Square className="h-4 w-4 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void submitPrompt()}
                disabled={!inputText.trim() && attachments.length === 0}
                aria-label="Send message"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-slate-950 transition-colors hover:bg-sky-400 disabled:bg-white/10 disabled:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <ArrowUp className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
