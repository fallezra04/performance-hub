import { serverConfig } from "@/server/config";
import { isSupabaseAuthConfigured } from "@/lib/supabase/config";
import { tokenStore } from "@/server/store";
import { checkSupabaseConnection } from "@/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const deep = new URL(request.url).searchParams.get("deep") === "1";
  const storage = tokenStore.status();
  const supabase = deep
    ? await checkSupabaseConnection()
    : { configured: storage.configured, reachable: null };

  return Response.json({
    ok: true,
    version: "2.0.0",
    ai: serverConfig.aiMode,
    strava: serverConfig.hasStrava ? "configured" : "disabled",
    auth: { configured: isSupabaseAuthConfigured() },
    storage,
    supabase,
  });
}
