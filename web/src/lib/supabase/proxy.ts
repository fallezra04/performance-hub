import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  isSupabaseAuthConfigured,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "./config";

/**
 * Refresh token Supabase dan simpan hasilnya ke cookie request + response.
 * Dipanggil dari proxy Next.js pada setiap navigasi halaman.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  if (!isSupabaseAuthConfigured()) return response;

  try {
    const supabase = createServerClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet, headers) {
            cookiesToSet.forEach(({ name, value }) => {
              request.cookies.set(name, value);
            });
            response = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) => {
              response.cookies.set(name, value, options);
            });
            Object.entries(headers).forEach(([key, value]) => {
              response.headers.set(key, value);
            });
          },
        },
      },
    );

    // Jangan menyisipkan kode lain di antara createServerClient dan getClaims.
    const { data } = await supabase.auth.getClaims();

    // Pengguna yang sudah login tidak perlu lagi membawa cookie tamu.
    if (data?.claims && request.cookies.get("ph_guest")) {
      request.cookies.delete("ph_guest");
      response.cookies.set("ph_guest", "", { maxAge: 0, path: "/" });
    }
  } catch (error) {
    console.warn(
      "[auth] Proxy gagal memperbarui sesi:",
      error instanceof Error ? error.message : error,
    );
  }

  return response;
}
