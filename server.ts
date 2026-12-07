import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing. Configure it in Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getTtsAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing. Configure it in Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function buildSystemInstruction(languageMode: string, customTone?: string): string {
  const languageDirective =
    languageMode === "hi"
      ? "Always reply in clear, natural Hindi using Devanagari script (हिन्दी). Use English only for technical terms, code snippets, or proper nouns when helpful."
      : languageMode === "hinglish"
      ? "Always reply in natural conversational Hinglish (Hindi words written in Roman/Latin script mixed cleanly with English)."
      : languageMode === "en"
      ? "Always reply in crisp, clear, natural English."
      : "Automatically detect the user's language (English, Hindi in Devanagari, or Hinglish) and reply fluently in the exact same language and script.";

  const toneDirective = customTone
    ? `Preferred tone: ${customTone}.`
    : "Be helpful, accurate, concise when appropriate, and thorough for complex questions.";

  return [
    "You are JARVIS AI, an intelligent bilingual personal assistant fluent in Hindi and English.",
    languageDirective,
    toneDirective,
    "Format responses cleanly using Markdown (headings, bullet lists, tables, and fenced code blocks with language tags when showing code).",
  ].join(" ");
}

function normalizeMimeType(mimeType: string): string {
  const base = (mimeType || "audio/webm").split(";")[0].trim().toLowerCase();
  if (base === "audio/x-m4a" || base === "audio/m4a") return "audio/mp4";
  return base || "audio/webm";
}

function sanitizeTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " Code block omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[#>*_~|-]+/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1400);
}

function extractApiErrorMessage(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (rawMessage.includes("GEMINI_API_KEY is missing")) {
    return { status: 500, message: rawMessage };
  }
  if (rawMessage.includes("429") || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Free-tier rate limit reached momentarily. Please wait a few seconds and try again.",
    };
  }
  if (rawMessage.includes("403") || rawMessage.includes("PERMISSION_DENIED") || rawMessage.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "API key permission error. Please verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  return { status: 500, message: rawMessage || "Unexpected server error." };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, model: "gemini-4-hydrogen" });
  });

  app.post("/api/chat/stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    try {
      const { messages, languageMode = "auto", thinkingMode = "fast", tone } = req.body ?? {};
      if (!Array.isArray(messages) || messages.length === 0) {
        res.write(`data: ${JSON.stringify({ type: "error", error: "Messages array is required." })}\n\n`);
        res.end();
        return;
      }

      const ai = getAiClient();
      const contents = messages.slice(-24).map((msg: {
        role?: string;
        text?: string;
        attachments?: Array<{ mimeType: string; data: string }>;
      }) => {
        const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
        if (Array.isArray(msg.attachments)) {
          for (const att of msg.attachments) {
            if (att?.data && att?.mimeType) {
              parts.push({
                inlineData: {
                  mimeType: att.mimeType,
                  data: att.data,
                },
              });
            }
          }
        }
        if (typeof msg.text === "string" && msg.text.trim().length > 0) {
          parts.push({ text: msg.text });
        }
        if (parts.length === 0) {
          parts.push({ text: " " });
        }
        return {
          role: msg.role === "assistant" ? "model" : "user",
          parts,
        };
      });

      const stream = await ai.models.generateContentStream({
        model: "gemini-4-hydrogen",
        contents,
        config: {
          systemInstruction: buildSystemInstruction(languageMode, tone),
          thinkingConfig: {
            thinkingLevel: thinkingMode === "deep" ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
          },
        },
      });

      for await (const chunk of stream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ type: "chunk", text: chunk.text })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
      res.end();
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      res.write(`data: ${JSON.stringify({ type: "error", error: parsed.message })}\n\n`);
      res.end();
    }
  });

  app.post("/api/transcribe", async (req, res) => {
    try {
      const { audioBase64, mimeType, languageHint = "auto" } = req.body ?? {};
      if (!audioBase64 || typeof audioBase64 !== "string") {
        res.status(400).json({ error: "Audio data is required." });
        return;
      }

      const ai = getAiClient();
      const normalizedMime = normalizeMimeType(mimeType);
      const hintPrompt =
        languageHint === "hi"
          ? "Transcribe this spoken audio accurately in Hindi (Devanagari script). Return only the spoken words without extra commentary."
          : languageHint === "en"
          ? "Transcribe this spoken audio accurately in English. Return only the spoken words without extra commentary."
          : "Transcribe this spoken audio accurately in the exact language spoken (Hindi in Devanagari, English, or natural Hinglish). Return only the spoken words without extra commentary.";

      const response = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: audioBase64,
              },
            },
            { text: hintPrompt },
          ],
        },
      });

      const text = (response.text ?? "").trim();
      res.json({ text });
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const { text, language = "auto", voiceName = "Kore" } = req.body ?? {};
      if (!text || typeof text !== "string") {
        res.status(400).json({ error: "Text is required for speech synthesis." });
        return;
      }

      const cleanText = sanitizeTextForSpeech(text);
      if (!cleanText) {
        res.status(400).json({ error: "No speakable text found." });
        return;
      }

      const ttsAi = getTtsAiClient();
      const stylePrompt =
        language === "hi"
          ? "Warm, clear, natural bilingual Hindi and English AI assistant voice."
          : "Clear, calm, articulate AI assistant voice.";

      const response = await ttsAi.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: stylePrompt,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: ["Puck", "Charon", "Kore", "Fenrir", "Zephyr"].includes(voiceName)
                  ? voiceName
                  : "Kore",
              },
            },
          },
        },
      });

      const audioPart = response.candidates?.[0]?.content?.parts?.find(
        (part) => part.inlineData?.data
      );
      if (!audioPart?.inlineData?.data) {
        res.status(502).json({ error: "Speech audio was not returned by the model." });
        return;
      }

      res.json({
        audioBase64: audioPart.inlineData.data,
        mimeType: audioPart.inlineData.mimeType || "audio/wav",
      });
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post("/api/storyboard", async (req, res) => {
    try {
      const { idea, format = "3d-cartoon", language = "auto" } = req.body ?? {};
      if (!idea || typeof idea !== "string" || !idea.trim()) {
        res.status(400).json({ error: "Story idea is required." });
        return;
      }

      const ai = getAiClient();
      const langLabel =
        language === "hi"
          ? "Write titles, summaries, and dialogues in Hindi (Devanagari), keeping technical visual prompts in English."
          : "Write in clear English (or match the user's Hindi/English language naturally).";

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Create a 4-scene production storyboard for a ${format} project based on this idea: "${idea.trim()}". ${langLabel}`,
        config: {
          systemInstruction:
            "You are a creative animation director designing structured 2D/3D cartoon and AI video storyboards.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              logline: { type: Type.STRING },
              visualStyle: { type: Type.STRING },
              characters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    appearance: { type: Type.STRING },
                  },
                },
              },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sceneNumber: { type: Type.INTEGER },
                    durationSec: { type: Type.INTEGER },
                    cameraShot: { type: Type.STRING },
                    action: { type: Type.STRING },
                    dialogue: { type: Type.STRING },
                    visualPrompt: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const jsonText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(jsonText);
      res.json({ storyboard: parsed });
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`JARVIS AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start JARVIS AI server:", err);
  process.exit(1);
});
