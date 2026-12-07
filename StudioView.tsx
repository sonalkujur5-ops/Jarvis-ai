import { useState } from "react";
import { Box, Check, Clapperboard, Copy, Film, Loader2, MessageSquare, Sparkles, Trash2 } from "lucide-react";
import type { CartoonFormat, LanguageMode, SavedStoryboard, StoryboardPlan } from "../types";

interface StudioViewProps {
  storyboards: SavedStoryboard[];
  defaultLanguage: LanguageMode;
  onSaveStoryboard: (board: SavedStoryboard) => void;
  onDeleteStoryboard: (id: string) => void;
  onSendToChat: (prompt: string) => void;
}

const FORMAT_OPTIONS: Array<{
  id: CartoonFormat;
  label: string;
  desc: string;
}> = [
  {
    id: "2d-cartoon",
    label: "2D Cartoon",
    desc: "Hand-drawn cel animation, flat vector characters, expressive storyboards",
  },
  {
    id: "3d-cartoon",
    label: "3D Cartoon",
    desc: "Stylized 3D animated characters, depth lighting, cinematic camera paths",
  },
  {
    id: "ai-video",
    label: "AI Video",
    desc: "Realistic or stylized motion clips with scene continuity and pacing",
  },
];

const SAMPLE_IDEAS: Array<{ label: string; idea: string; format: CartoonFormat }> = [
  {
    label: "3D Robot Diwali Story (Hindi)",
    idea: "एक छोटा 3D रोबोट पहली बार अपने गाँव में दिवाली के दीये जलाना सीखता है और बच्चों के साथ खुशियाँ बाँटता है।",
    format: "3d-cartoon",
  },
  {
    label: "2D Clever Sparrow",
    idea: "A clever little sparrow helps forest animals build a bridge across a monsoon stream using teamwork.",
    format: "2d-cartoon",
  },
  {
    label: "Space Explorer Short",
    idea: "An astronaut lands on an icy moon and discovers bioluminescent crystal caves beneath the surface.",
    format: "ai-video",
  },
];

export function StudioView({
  storyboards,
  defaultLanguage,
  onSaveStoryboard,
  onDeleteStoryboard,
  onSendToChat,
}: StudioViewProps) {
  const [format, setFormat] = useState<CartoonFormat>("3d-cartoon");
  const [language, setLanguage] = useState<LanguageMode>(defaultLanguage);
  const [idea, setIdea] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeBoard, setActiveBoard] = useState<StoryboardPlan | null>(
    storyboards[0]?.plan ?? null
  );
  const [copiedScene, setCopiedScene] = useState<number | null>(null);

  async function handleGenerateStoryboard(e?: React.FormEvent) {
    e?.preventDefault();
    if (!idea.trim() || isGenerating) return;

    setIsGenerating(true);
    setError(null);

    try {
      const res = await fetch("/api/storyboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: idea.trim(), format, language }),
      });
      const data = await res.json();
      if (!res.ok || !data.storyboard) {
        throw new Error(data.error || "Could not generate storyboard.");
      }

      const plan: StoryboardPlan = data.storyboard;
      setActiveBoard(plan);
      onSaveStoryboard({
        id: `sb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        format,
        language,
        idea: idea.trim(),
        createdAt: Date.now(),
        plan,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to build storyboard.");
    } finally {
      setIsGenerating(false);
    }
  }

  async function copyPrompt(sceneNumber: number, prompt: string) {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedScene(sceneNumber);
      setTimeout(() => setCopiedScene(null), 1600);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#090B0F] px-4 sm:px-8 py-6 pb-safe">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header */}
        <div className="border-b border-white/8 pb-5">
          <div className="text-xs font-medium text-sky-400">
            Future Feature Roadmap · Free Script Planner Active
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            AI Video & 2D/3D Cartoon Studio
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400 leading-relaxed">
            Direct video rendering and 2D/3D cartoon animation exports are reserved as future studio upgrades. Today, you can plan complete 4-scene Hindi and English storyboards for free using JARVIS.
          </p>
        </div>

        {/* Future Modules Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-white/8 bg-[#11151D] p-5">
            <div className="flex items-center justify-between">
              <Clapperboard className="h-5 w-5 text-sky-400" />
              <span className="text-xs text-slate-500">Coming Soon</span>
            </div>
            <h2 className="mt-3 font-display text-base font-semibold text-white">
              2D Cartoon Animation
            </h2>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Frame-by-frame illustrated scenes, expressive character rigs, and Hindi/English voiceover sync.
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#11151D] p-5">
            <div className="flex items-center justify-between">
              <Box className="h-5 w-5 text-sky-400" />
              <span className="text-xs text-slate-500">Coming Soon</span>
            </div>
            <h2 className="mt-3 font-display text-base font-semibold text-white">
              3D Cartoon Characters
            </h2>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Stylized 3D character turnaround sheets, lighting setups, and multi-angle animated shorts.
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#11151D] p-5">
            <div className="flex items-center justify-between">
              <Film className="h-5 w-5 text-sky-400" />
              <span className="text-xs text-slate-500">Coming Soon</span>
            </div>
            <h2 className="mt-3 font-display text-base font-semibold text-white">
              AI Video Generation
            </h2>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              Text-to-video and storyboard-to-video clip synthesis optimized for iPad viewing and sharing.
            </p>
          </div>
        </div>

        {/* Interactive Free Storyboard & Script Planner */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form */}
          <form
            onSubmit={handleGenerateStoryboard}
            className="lg:col-span-5 rounded-2xl border border-white/8 bg-[#11151D] p-5 space-y-5"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Free Storyboard & Script Planner
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Draft characters, Hindi/English dialogue, and shot prompts ready for future rendering.
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Target Format
              </label>
              <div className="grid grid-cols-3 gap-2">
                {FORMAT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={`min-h-[44px] rounded-xl border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      format === opt.id
                        ? "border-sky-400/50 bg-sky-500/15 text-sky-300"
                        : "border-white/8 bg-[#151A24] text-slate-300 hover:bg-white/6"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Script Language
              </label>
              <div className="flex items-center gap-1 rounded-xl border border-white/8 bg-[#151A24] p-1">
                {(
                  [
                    { id: "auto", label: "Auto" },
                    { id: "en", label: "English" },
                    { id: "hi", label: "हिन्दी" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLanguage(item.id)}
                    className={`flex-1 min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                      language === item.id
                        ? "bg-[#222B3B] text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="storyboard-idea" className="block text-xs font-medium text-slate-300">
                Story Idea (English or हिन्दी)
              </label>
              <textarea
                id="storyboard-idea"
                rows={4}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="Describe your cartoon or short video idea..."
                className="w-full rounded-xl border border-white/10 bg-[#0D1016] p-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-500">Quick Examples</div>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_IDEAS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setIdea(sample.idea);
                      setFormat(sample.format);
                    }}
                    className="min-h-[34px] rounded-lg border border-white/8 bg-[#151A24] px-2.5 text-xs text-slate-300 hover:border-sky-400/40 hover:text-white"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={!idea.trim() || isGenerating}
              className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:bg-white/10 disabled:text-slate-500"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Building Storyboard…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Generate Free Storyboard</span>
                </>
              )}
            </button>
          </form>

          {/* Right Preview */}
          <div className="lg:col-span-7 space-y-6">
            {activeBoard ? (
              <div className="rounded-2xl border border-white/8 bg-[#11151D] p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/8 pb-4">
                  <div>
                    <h3 className="font-display text-xl font-semibold text-white">
                      {activeBoard.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-300">{activeBoard.logline}</p>
                    <div className="mt-2 text-xs text-slate-400">
                      Visual Direction: {activeBoard.visualStyle}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToChat(
                        `Expand this storyboard "${activeBoard.title}" into a full voiceover script with Hindi and English dialogue:\n\n${activeBoard.logline}`
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#161C28] px-3.5 text-xs font-medium text-slate-100 hover:border-sky-400/40 whitespace-nowrap"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-sky-400" />
                    <span>Refine in Chat</span>
                  </button>
                </div>

                {activeBoard.characters?.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-slate-400">Characters</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {activeBoard.characters.map((char, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-white/8 bg-[#151A24] p-3"
                        >
                          <div className="text-sm font-semibold text-white">{char.name}</div>
                          <div className="mt-1 text-xs text-slate-400 leading-relaxed">
                            {char.appearance}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="text-xs font-medium text-slate-400">4-Scene Sequence</div>
                  {activeBoard.scenes?.map((scene) => (
                    <div
                      key={scene.sceneNumber}
                      className="rounded-xl border border-white/8 bg-[#151A24] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-medium text-sky-300 tabular-nums">
                          Scene {scene.sceneNumber} · {scene.durationSec}s · {scene.cameraShot}
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyPrompt(scene.sceneNumber, scene.visualPrompt)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs text-slate-400 hover:bg-white/8 hover:text-white"
                        >
                          {copiedScene === scene.sceneNumber ? (
                            <Check className="h-3.5 w-3.5 text-sky-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedScene === scene.sceneNumber ? "Copied" : "Copy Prompt"}</span>
                        </button>
                      </div>
                      <p className="text-sm text-slate-100">{scene.action}</p>
                      {scene.dialogue && (
                        <p className="text-xs text-slate-300 italic">“{scene.dialogue}”</p>
                      )}
                      <div className="rounded-lg bg-[#0D1016] px-3 py-2 font-mono text-[11px] text-slate-400">
                        {scene.visualPrompt}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 bg-[#11151D]/60 p-10 text-center">
                <Film className="mx-auto h-7 w-7 text-slate-500" />
                <p className="mt-3 text-sm font-medium text-slate-200">
                  No storyboard generated yet
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Pick 2D Cartoon, 3D Cartoon, or AI Video on the left and enter an idea to create a shot-by-shot plan.
                </p>
              </div>
            )}

            {/* Saved Storyboards History */}
            {storyboards.length > 0 && (
              <div className="rounded-2xl border border-white/8 bg-[#11151D] p-5">
                <div className="mb-3 text-sm font-semibold text-white">Saved Storyboards</div>
                <div className="divide-y divide-white/8">
                  {storyboards.map((item) => (
                    <div
                      key={item.id}
                      className="flex min-h-[52px] items-center justify-between gap-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveBoard(item.plan)}
                        className="min-w-0 flex-1 text-left hover:text-sky-300"
                      >
                        <div className="truncate text-sm font-medium text-slate-100">
                          {item.plan.title}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {item.format} · {item.plan.scenes?.length ?? 0} scenes ·{" "}
                          {new Date(item.createdAt).toLocaleDateString()}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteStoryboard(item.id)}
                        aria-label={`Delete ${item.plan.title}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
