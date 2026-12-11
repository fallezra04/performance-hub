import { generatePlan } from "@/server/ai";
import { AppError, badRequest, errorResponse } from "@/server/http";
import { isKey, isObject, validatePlanPayload } from "@/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw badRequest("Body JSON tidak valid");
    }

    if (!isKey(body.key)) throw badRequest("Body key tidak valid");
    if (!isObject(body.profile)) throw badRequest("Body profile harus berupa object");
    if (!isObject(body.load)) throw badRequest("Body load harus berupa object");
    if (!isObject(body.draft)) throw badRequest("Body draft harus berupa object");

    const recentActivities = Array.isArray(body.recentActivities) ? body.recentActivities : [];

    const result = await generatePlan({
      profile: body.profile,
      load: body.load,
      recentActivities,
      draft: body.draft,
      model: typeof body.model === "string" ? body.model : undefined,
    });

    const validation = validatePlanPayload(result.plan);
    if (!validation.ok) {
      throw new AppError(
        422,
        "AI_BAD_OUTPUT",
        `Rencana tidak valid: ${validation.errors.slice(0, 5).join("; ")}`,
      );
    }

    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
