import { baseUrlFrom } from "@/server/config";
import { AppError, badRequest, errorResponse } from "@/server/http";
import { buildAuthorizeUrl } from "@/server/strava";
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
  const key = url.searchParams.get("key");
  if (!isKey(key)) return errorResponse(badRequest("Parameter key tidak valid"));

  try {
    return Response.redirect(buildAuthorizeUrl(key, baseUrl), 302);
  } catch (error) {
    // Halaman ini dibuka langsung oleh browser, jadi tampilkan lewat UI
    // (toast) daripada JSON mentah "Terjadi kesalahan pada server".
    if (error instanceof AppError) {
      return backToApp(baseUrl, {
        strava: "error",
        key,
        message: error.message,
      });
    }
    return errorResponse(error);
  }
}
