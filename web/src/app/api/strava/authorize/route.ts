import { baseUrlFrom } from "@/server/config";
import { badRequest, errorResponse } from "@/server/http";
import { buildAuthorizeUrl } from "@/server/strava";
import { isKey } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  if (!isKey(key)) return errorResponse(badRequest("Parameter key tidak valid"));

  try {
    return Response.redirect(buildAuthorizeUrl(key, baseUrlFrom(request)), 302);
  } catch (error) {
    return errorResponse(error);
  }
}
