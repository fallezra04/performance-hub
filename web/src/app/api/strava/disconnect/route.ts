import { badRequest, errorResponse } from "@/server/http";
import { deauthorize } from "@/server/strava";
import { tokenStore } from "@/server/store";
import { isKey } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return errorResponse(badRequest("Body JSON tidak valid"));
  }

  const key = body.key;
  if (!isKey(key)) return errorResponse(badRequest("Body key tidak valid"));

  const record = await tokenStore.getRecord(key);
  if (record?.strava) {
    try {
      await deauthorize(record.strava.accessToken);
    } catch (error) {
      console.warn("[strava/disconnect]", (error as Error).message);
    }
    await tokenStore.deleteRecord(key);
  }

  return Response.json({ ok: true });
}
