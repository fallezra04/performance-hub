import { baseUrlFrom } from "@/server/config";
import { AppError, errorResponse } from "@/server/http";
import { exchangeCode } from "@/server/strava";
import { tokenStore } from "@/server/store";
import { isKey } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function backToApp(baseUrl: string, params: Record<string, string>): Response {
  const query = new URLSearchParams(params);
  return Response.redirect(`${baseUrl}/?${query.toString()}`, 302);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const baseUrl = baseUrlFrom(request);
  const state = url.searchParams.get("state") ?? "";
  const key = isKey(state) ? state : "";
  const oauthError = url.searchParams.get("error");
  const code = url.searchParams.get("code");

  if (oauthError) {
    return backToApp(baseUrl, {
      strava: "error",
      key,
      message: `Strava menolak akses (${oauthError})`,
    });
  }
  if (!key) {
    return backToApp(baseUrl, {
      strava: "error",
      message: "Parameter state tidak valid",
    });
  }
  if (!code) {
    return backToApp(baseUrl, {
      strava: "error",
      key,
      message: "Kode otorisasi Strava tidak ditemukan",
    });
  }

  try {
    const token = await exchangeCode(code);
    const existing = await tokenStore.getRecord(key);
    await tokenStore.saveRecord(key, {
      strava: token,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    });
    return backToApp(baseUrl, { strava: "ok", key });
  } catch (error) {
    const message =
      error instanceof AppError ? error.message : "Terjadi kesalahan pada server";
    console.warn("[strava/callback]", message);
    return backToApp(baseUrl, { strava: "error", key, message });
  }
}

export async function POST(request: Request) {
  return errorResponse(new AppError(405, "BAD_REQUEST", "Metode tidak didukung"));
}
