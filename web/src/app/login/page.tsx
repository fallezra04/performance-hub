import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginView } from "@/components/login";
import { friendlyAuthError, safeNextPath } from "@/lib/auth";
import {
  isSupabaseAuthConfigured,
  SUPABASE_URL,
} from "@/lib/supabase/config";
import { getViewer } from "@/lib/supabase/server";
import { getGoogleProviderStatus } from "@/lib/supabase/providers";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk · Performance Hub",
  description: "Masuk dengan Google untuk memakai Performance Hub.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const configured = isSupabaseAuthConfigured();

  if (configured) {
    const viewer = await getViewer();
    if (viewer.userId) redirect(next);
  }

  const googleEnabled = configured ? await getGoogleProviderStatus() : false;

  return (
    <LoginView
      configured={configured}
      googleEnabled={googleEnabled}
      initialError={params.error ? friendlyAuthError(params.error) : null}
      supabaseHost={
        configured ? SUPABASE_URL.replace(/^https?:\/\//, "") : null
      }
    />
  );
}
