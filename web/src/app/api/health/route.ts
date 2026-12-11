import { serverConfig } from "@/server/config";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ ok: true, version: "2.0.0", ai: serverConfig.aiMode });
}
