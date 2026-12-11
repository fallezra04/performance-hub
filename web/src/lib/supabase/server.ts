import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { guestViewer, type Viewer } from "@/lib/auth";
import {
  isSupabaseAuthConfigured,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "./config";

/**
 * Klien Supabase untuk Server Component, Server Action, dan Route Handler.
 * Cookie request dipakai agar sesi yang dibuat di browser bisa diverifikasi.
 */
export async function createClient() {
  if (!isSupabaseAuthConfigured()) {
    throw new Error(
      "Supabase Auth belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Component tidak boleh menulis cookie. Refresh sesi
          // ditangani oleh proxy, jadi kegagalan ini aman diabaikan.
        }
      },
    },
  });
}

function stringFrom(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/**
 * Identitas pengguna untuk satu request. Mengembalikan guest bila belum
 * login, Supabase belum dikonfigurasi, atau verifikasi token gagal.
 */
export async function getViewer(): Promise<Viewer> {
  if (!isSupabaseAuthConfigured()) return guestViewer;

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims as Record<string, unknown> | undefined;
    const userId = stringFrom(claims?.sub);
    if (!userId) return guestViewer;

    const metadata = (claims?.user_metadata ?? {}) as Record<string, unknown>;
    return {
      userId,
      email: stringFrom(claims?.email),
      name:
        stringFrom(metadata.full_name) ??
        stringFrom(metadata.name) ??
        stringFrom(metadata.preferred_username),
      avatarUrl: stringFrom(metadata.avatar_url) ?? stringFrom(metadata.picture),
      isGuest: false,
    };
  } catch (error) {
    console.warn(
      "[auth] Gagal membaca sesi Supabase:",
      error instanceof Error ? error.message : error,
    );
    return guestViewer;
  }
}
