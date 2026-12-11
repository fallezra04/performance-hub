import type { AiPlanResponse, ChatMessage, PlanPayload, StravaStatus } from "./types";

export class ApiError extends Error {
  code: string;
  statusCode?: number;

  constructor(code: string, message: string, statusCode?: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.statusCode = statusCode;
  }

  get isAiUnavailable(): boolean {
    return this.code === "AI_UNAVAILABLE" || this.code === "AI_BAD_OUTPUT";
  }
}

async function request<T>(
  path: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<T> {
  const { timeoutMs = 30_000, ...rest } = init ?? {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(path, {
      ...rest,
      signal: controller.signal,
      headers: {
        ...(rest.body ? { "Content-Type": "application/json" } : {}),
        ...(rest.headers ?? {}),
      },
    });

    const text = await response.text();
    let body: Record<string, unknown> = {};
    if (text) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
      } catch {
        body = {};
      }
    }

    if (!response.ok) {
      throw new ApiError(
        String(body.code ?? `HTTP_${response.status}`),
        String(body.error ?? `Permintaan gagal (${response.status}).`),
        response.status,
      );
    }

    return body as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("TIMEOUT", "Permintaan melebihi batas waktu.");
    }
    throw new ApiError("NETWORK", "Tidak bisa menghubungi server.");
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  async health(): Promise<boolean> {
    try {
      const body = await request<{ ok?: boolean }>("/api/health", { timeoutMs: 5_000 });
      return body.ok === true;
    } catch {
      return false;
    }
  },

  authorizeUrl(key: string): string {
    return `/api/strava/authorize?key=${encodeURIComponent(key)}`;
  },

  async stravaStatus(key: string): Promise<StravaStatus> {
    const body = await request<{ connected?: boolean; athleteId?: number; expiresAt?: number }>(
      `/api/strava/status?key=${encodeURIComponent(key)}`,
      { timeoutMs: 12_000 },
    );
    return {
      connected: body.connected === true,
      athleteId: body.athleteId,
      expiresAt: body.expiresAt,
    };
  },

  async fetchActivities(key: string, afterIso: string): Promise<Record<string, unknown>[]> {
    const body = await request<{ activities?: Record<string, unknown>[] }>(
      `/api/strava/activities?key=${encodeURIComponent(key)}&after=${encodeURIComponent(afterIso)}`,
      { timeoutMs: 45_000 },
    );
    return Array.isArray(body.activities) ? body.activities : [];
  },

  async disconnect(key: string): Promise<void> {
    await request("/api/strava/disconnect", {
      method: "POST",
      body: JSON.stringify({ key }),
      timeoutMs: 15_000,
    });
  },

  async generatePlan(input: {
    key: string;
    model: string;
    profile: Record<string, unknown>;
    load: Record<string, unknown>;
    recentActivities: Record<string, unknown>[];
    draft: PlanPayload;
  }): Promise<AiPlanResponse> {
    const body = await request<{ plan?: PlanPayload; modelUsed?: string; fallback?: boolean }>(
      "/api/ai/plan",
      {
        method: "POST",
        body: JSON.stringify({
          key: input.key,
          model: input.model,
          profile: input.profile,
          load: input.load,
          recentActivities: input.recentActivities,
          draft: input.draft,
        }),
        timeoutMs: 180_000,
      },
    );
    if (!body.plan || typeof body.plan !== "object") {
      throw new ApiError("AI_BAD_OUTPUT", "AI tidak mengembalikan rencana yang valid.");
    }
    return {
      plan: body.plan,
      modelUsed: body.modelUsed ?? null,
      fallback: body.fallback === true,
    };
  },

  async chat(input: {
    key: string;
    model: string;
    messages: ChatMessage[];
    context: Record<string, unknown>;
  }): Promise<string> {
    const body = await request<{ reply?: string }>("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        key: input.key,
        model: input.model,
        messages: input.messages.map((message) => ({
          role: message.role,
          content: message.content,
        })),
        context: input.context,
      }),
      timeoutMs: 120_000,
    });
    const reply = String(body.reply ?? "").trim();
    if (!reply) throw new ApiError("AI_BAD_OUTPUT", "Coach tidak mengirim jawaban.");
    return reply;
  },
};
