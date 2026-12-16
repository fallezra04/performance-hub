import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginView } from "@/components/login";
import { friendlyAuthError, safeNextPath } from "@/lib/auth";
import { isSupabaseAuthConfigured, SUPABASE_URL } from "@/lib/supabase/config";
import { getViewer } from "@/lib/supabase/server";
import { serverConfig } from "@/server/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk · Performance Hub",
  description: "Masuk atau daftar akun Performance Hub dengan email dan password.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const configured = isSupabaseAuthConfigured();

  if (configured) {
    const viewer = await getViewer();
    if (viewer.userId) redirect(next);
  }

  return (
    <LoginView
      configured={configured}
      autoConfirm={configured && serverConfig.authAutoConfirm}
      initialMode={params.mode === "daftar" ? "signup" : "login"}
      nextPath={next}
      initialError={params.error ? friendlyAuthError(params.error) : null}
      supabaseHost={
        configured ? SUPABASE_URL.replace(/^https?:\/\//, "") : null
      }
    />
  );
}
