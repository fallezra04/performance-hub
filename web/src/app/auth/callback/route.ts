import { NextResponse, type NextRequest } from "next/server";
import { friendlyAuthError, safeNextPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Supabase mengembalikan ?code=... setelah izin Google diberikan.
 * Code ditukar menjadi sesi cookie di server, lalu pengguna diarahkan ke app.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));
  const providerError =
    searchParams.get("error_description") ??
    searchParams.get("error") ??
    searchParams.get("error_code");

  if (providerError) {
    return loginError(request, providerError);
  }

  if (!code) {
    return loginError(
      request,
      "Kode otorisasi Google tidak ditemukan. Coba login ulang.",
    );
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return loginError(request, error.message);
    }

    const response = NextResponse.redirect(new URL(next, request.url));
    response.cookies.set("ph_guest", "", { maxAge: 0, path: "/" });
    return response;
  } catch (error) {
    return loginError(
      request,
      error instanceof Error ? error.message : "Pertukaran sesi gagal.",
    );
  }
}

function loginError(request: NextRequest, raw: string) {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", friendlyAuthError(raw));
  return NextResponse.redirect(url);
}
