import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseAuthConfigured } from "@/lib/supabase/config";
import { baseUrlFrom } from "@/server/config";

export async function POST(request: NextRequest) {
  if (isSupabaseAuthConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      // Cookie tetap dibersihkan di bawah walau server Auth tidak terjangkau.
    }
  }

  // Pakai host pengunjung, supaya keluar dari HP lewat Wi-Fi tidak
  // melempar pengguna ke http://localhost:3000/login.
  const response = NextResponse.redirect(new URL("/login", baseUrlFrom(request)), {
    status: 303,
  });
  response.cookies.set("ph_guest", "", { maxAge: 0, path: "/" });
  return response;
}
