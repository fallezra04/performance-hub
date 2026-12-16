import { NextResponse, type NextRequest } from "next/server";
import { friendlyAuthError, safeNextPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { baseUrlFrom } from "@/server/config";

const OTP_TYPES = new Set([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

/**
 * Supabase mengembalikan ?code=... (PKCE) atau ?token_hash=...&type=...
 * setelah konfirmasi email atau izin OAuth. Keduanya ditukar menjadi sesi
 * cookie di server, lalu pengguna diarahkan ke aplikasi.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type");
  const next = safeNextPath(searchParams.get("next"));
  const providerError =
    searchParams.get("error_description") ??
    searchParams.get("error") ??
    searchParams.get("error_code");

  if (providerError) {
    return loginError(request, providerError);
  }

  try {
    const supabase = await createClient();

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) return loginError(request, error.message);
    } else if (tokenHash && otpType && OTP_TYPES.has(otpType)) {
      const { error } = await supabase.auth.verifyOtp({
        type: otpType as
          | "signup"
          | "invite"
          | "magiclink"
          | "recovery"
          | "email_change"
          | "email",
        token_hash: tokenHash,
      });
      if (error) return loginError(request, error.message);
    } else {
      return loginError(
        request,
        "Kode konfirmasi tidak ditemukan. Coba masuk ulang atau minta email baru.",
      );
    }

    const response = NextResponse.redirect(new URL(next, baseUrlFrom(request)));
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
  const url = new URL("/login", baseUrlFrom(request));
  url.searchParams.set("error", friendlyAuthError(raw));
  return NextResponse.redirect(url);
}
