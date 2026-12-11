import { badRequest, errorResponse } from "@/server/http";
import { tokenStore } from "@/server/store";
import { isKey } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  if (!isKey(key)) return errorResponse(badRequest("Parameter key tidak valid"));

  const record = await tokenStore.getRecord(key);
  if (!record?.strava) return Response.json({ connected: false });

  return Response.json({
    connected: true,
    athleteId: record.strava.athleteId,
    scope: record.strava.scope,
    expiresAt: record.strava.expiresAt,
  });
}
