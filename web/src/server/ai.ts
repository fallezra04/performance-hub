import {
  DEFAULT_AI_MODEL,
  findAiModel,
  normalizeAiModelId,
  type AiModelSpeed,
} from "@/lib/ai-models";
import { serverConfig } from "./config";
import { aiBadOutput, aiUnavailable } from "./http";
import {
  CHAT_SYSTEM_INSTRUCTION,
  PLAN_SYSTEM_INSTRUCTION,
  buildChatPrompt,
  buildPlanPrompt,
} from "./prompts";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Model yang lebih besar butuh waktu lebih lama di free tier. Beri batas
// waktu per kelas model supaya chat tidak menggantung terlalu lama.
const TIMEOUT_BY_SPEED: Record<AiModelSpeed, number> = {
  fast: 45_000,
  balanced: 60_000,
  slow: 100_000,
};

function resolveModel(requested?: string): string {
  if (requested && findAiModel(requested)) return requested;
  if (requested) return normalizeAiModelId(requested);
  return normalizeAiModelId(serverConfig.geminiModel || DEFAULT_AI_MODEL);
}

function modelTimeout(model: string): number {
  const speed = findAiModel(model)?.speed;
  return speed ? TIMEOUT_BY_SPEED[speed] : TIMEOUT_BY_SPEED.fast;
}

const PLAN_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    weeks: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          weekIndex: { type: "INTEGER" },
          phase: { type: "STRING", enum: ["base", "build", "peak", "taper", "deload"] },
          targetVolumeKm: { type: "NUMBER" },
          focus: { type: "STRING" },
          sessions: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                dayOfWeek: { type: "INTEGER" },
                type: {
                  type: "STRING",
                  enum: ["easy", "long", "tempo", "interval", "recovery", "rest", "cross"],
                },
                title: { type: "STRING" },
                description: { type: "STRING" },
                distanceKm: { type: "NUMBER", nullable: true },
                durationMin: { type: "INTEGER", nullable: true },
                targetPaceSecPerKm: { type: "INTEGER", nullable: true },
                targetZone: { type: "STRING", enum: ["Z1", "Z2", "Z3", "Z4", "Z5"], nullable: true },
                rationale: { type: "STRING" },
              },
              required: [
                "dayOfWeek",
                "type",
                "title",
                "description",
                "distanceKm",
                "durationMin",
                "targetPaceSecPerKm",
                "targetZone",
                "rationale",
              ],
            },
          },
        },
        required: ["weekIndex", "phase", "targetVolumeKm", "focus", "sessions"],
      },
    },
    warnings: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["summary", "weeks", "warnings"],
} as const;

function ensureEnabled(): void {
  if (serverConfig.aiMode === "disabled") {
    throw aiUnavailable("Layanan AI belum dikonfigurasi (GEMINI_API_KEY kosong)");
  }
}

async function callGemini(input: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  schema: unknown | null;
  temperature: number;
}): Promise<string> {
  const url = `${API_BASE}/${encodeURIComponent(input.model)}:generateContent?key=${encodeURIComponent(serverConfig.geminiApiKey)}`;

  const generationConfig: Record<string, unknown> = { temperature: input.temperature };
  if (input.schema) {
    generationConfig.responseMimeType = "application/json";
    generationConfig.responseSchema = input.schema;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: input.systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: input.userPrompt }] }],
        generationConfig,
      }),
      signal: AbortSignal.timeout(modelTimeout(input.model)),
    });
  } catch (error) {
    const name = (error as Error).name;
    throw aiUnavailable(
      name === "TimeoutError" || name === "AbortError"
        ? `${input.model} tidak merespons (timeout). Coba model yang lebih ringan.`
        : `Gagal menghubungi Gemini (${input.model})`,
    );
  }

  if (response.status === 429) {
    throw aiUnavailable(
      `Kuota free tier ${input.model} habis atau terlalu banyak permintaan (HTTP 429). Coba lagi nanti atau pilih model lain.`,
    );
  }
  if (response.status === 404) {
    throw aiUnavailable(
      `Model ${input.model} tidak tersedia untuk API key ini (HTTP 404). Pilih model lain.`,
    );
  }
  if (!response.ok) {
    throw aiUnavailable(
      `Gemini (${input.model}) gagal memproses permintaan (HTTP ${response.status})`,
    );
  }

  let data: Record<string, unknown>;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    throw aiBadOutput("Respons Gemini tidak dapat dibaca");
  }

  const candidates = data.candidates as
    | Array<{ content?: { parts?: Array<{ text?: string }> } }>
    | undefined;
  const text = (candidates?.[0]?.content?.parts ?? [])
    .map((part) => part?.text)
    .filter((part): part is string => typeof part === "string")
    .join("");

  if (!text.trim()) throw aiBadOutput("Gemini tidak mengembalikan konten");
  return text;
}

function parsePlanJson(text: string): Record<string, unknown> {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    throw aiBadOutput("Gemini mengembalikan JSON yang tidak valid");
  }
}

export async function generatePlan(input: {
  profile: unknown;
  load: unknown;
  recentActivities: unknown;
  draft: unknown;
  model?: string;
}): Promise<{ plan: Record<string, unknown>; modelUsed: string; fallback: boolean }> {
  ensureEnabled();
  const model = resolveModel(input.model);

  if (serverConfig.aiMode === "mock") {
    return {
      plan: JSON.parse(JSON.stringify(input.draft)) as Record<string, unknown>,
      modelUsed: "mock",
      fallback: true,
    };
  }

  const text = await callGemini({
    model,
    systemInstruction: PLAN_SYSTEM_INSTRUCTION,
    userPrompt: buildPlanPrompt(input),
    schema: PLAN_SCHEMA,
    temperature: 0.4,
  });

  return {
    plan: parsePlanJson(text),
    modelUsed: model,
    fallback: false,
  };
}

export async function chat(input: {
  messages: Array<{ role: string; content: string }>;
  context: unknown;
  model?: string;
}): Promise<{ reply: string }> {
  ensureEnabled();
  const model = resolveModel(input.model);

  if (serverConfig.aiMode === "mock") {
    return {
      reply:
        "Mode demo: saya belum terhubung ke Gemini, jadi ini balasan contoh. " +
        "Kabari bagaimana perasaan tubuhmu hari ini, lalu kita sesuaikan intensitas sesi berikutnya. " +
        "Jika ada nyeri yang menetap, hentikan latihan dan konsultasikan ke tenaga medis.",
    };
  }

  const text = await callGemini({
    model,
    systemInstruction: CHAT_SYSTEM_INSTRUCTION,
    userPrompt: buildChatPrompt(input),
    schema: null,
    temperature: 0.5,
  });
  return { reply: text.trim() };
}
