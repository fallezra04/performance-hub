import { AppError, badRequest, errorResponse, notConnected } from "@/server/http";
import { fetchActivities, refreshAccessToken } from "@/server/strava";
import { tokenStore } from "@/server/store";
import { isKey } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const key = url.searchParams.get("key");
  if (!isKey(key)) return errorResponse(badRequest("Parameter key tidak valid"));

  const afterRaw = url.searchParams.get("after");
  const parsedAfter = afterRaw ? new Date(afterRaw) : new Date(Date.now() - 84 * 86_400_000);
  const after = Number.isNaN(parsedAfter.getTime())
    ? new Date(Date.now() - 84 * 86_400_000)
    : parsedAfter;

  try {
    const record = await tokenStore.getRecord(key);
    if (!record?.strava) throw notConnected();

    const now = Math.floor(Date.now() / 1000);
    let current = record.strava;

    if (current.expiresAt - 600 < now) {
      const token = await refreshAccessToken(current.refreshToken, current.athleteId);
      current = {
        ...current,
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
        expiresAt: token.expiresAt,
        athleteId: token.athleteId,
        scope: token.scope || current.scope,
      };
      await tokenStore.saveRecord(key, { ...record, strava: current });
    }

    const activities = await fetchActivities(current.accessToken, after);
    return Response.json({ activities });
  } catch (error) {
    if (error instanceof AppError) return errorResponse(error);
    return errorResponse(error);
  }
}
