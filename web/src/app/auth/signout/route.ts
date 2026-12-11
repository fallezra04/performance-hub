import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseAuthConfigured } from "@/lib/supabase/config";

export async function POST(request: NextRequest) {
  if (isSupabaseAuthConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      // Cookie tetap dibersihkan di bawah walau server Auth tidak terjangkau.
    }
  }

  const response = NextResponse.redirect(new URL("/login", request.url), {
    status: 303,
  });
  response.cookies.set("ph_guest", "", { maxAge: 0, path: "/" });
  return response;
}
