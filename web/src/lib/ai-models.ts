export type AiModelSpeed = "fast" | "balanced" | "slow";

export interface AiModelOption {
  id: string;
  label: string;
  summary: string;
  detail: string;
  speed: AiModelSpeed;
}

/**
 * Model Gemini yang tersedia untuk API key free tier.
 * Kuota dan ketersediaan bisa berubah dari sisi Google, jadi server tetap
 * memvalidasi id dan memakai model default bila id tidak dikenal.
 */
export const AI_MODELS: readonly AiModelOption[] = [
  {
    id: "gemini-3-flash-preview",
    label: "Gemini 3 Flash",
    summary: "Generasi Gemini 3 pertama, cepat dan cukup kuat.",
    detail:
      "Masih berstatus preview di API. Cocok untuk chat dan penyempurnaan rencana dengan latensi rendah.",
    speed: "fast",
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash Lite",
    summary: "Lite generasi 3.1, ringan dan hemat kuota.",
    detail:
      "Pilihan cadangan saat model yang lebih baru sedang kena limit kuota free tier.",
    speed: "fast",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash Lite",
    summary: "Tercepat dan paling hemat kuota.",
    detail:
      "Pilihan default untuk chat harian dan penyempurnaan rencana. Biasanya menjawab di bawah 3 detik.",
    speed: "fast",
  },
  {
    id: "gemini-3.6-flash",
    label: "Gemini 3.6 Flash",
    summary: "Lebih pintar, tetapi berpikir lebih lama.",
    detail:
      "Satu jawaban bisa memakan 20–40 detik karena model memakai proses berpikir internal.",
    speed: "slow",
  },
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash",
    summary: "Paling kuat di free tier, paling lambat.",
    detail:
      "Pakai bila butuh penalaran paling dalam. Latensi bisa 20–50 detik per jawaban.",
    speed: "slow",
  },
];

export const DEFAULT_AI_MODEL = "gemini-3.5-flash-lite";

export const AI_MODEL_SPEED_LABEL: Record<AiModelSpeed, string> = {
  fast: "cepat",
  balanced: "seimbang",
  slow: "lambat",
};

export function findAiModel(id: string | null | undefined): AiModelOption | null {
  if (!id) return null;
  return AI_MODELS.find((model) => model.id === id) ?? null;
}

export function normalizeAiModelId(value: unknown): string {
  return typeof value === "string" && findAiModel(value) ? value : DEFAULT_AI_MODEL;
}

export function aiModelLabel(value: unknown): string {
  return findAiModel(typeof value === "string" ? value : null)?.label ?? "Gemini";
}
