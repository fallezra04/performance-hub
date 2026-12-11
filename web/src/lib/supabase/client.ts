"use client";

import { createBrowserClient } from "@supabase/ssr";
import {
  isSupabaseAuthConfigured,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "./config";

type BrowserClient = ReturnType<typeof createBrowserClient>;

let browserClient: BrowserClient | null = null;

/**
 * Klien Supabase untuk komponen browser. Sesi disimpan di cookie oleh
 * @supabase/ssr agar callback OAuth bisa ditukar di route handler server.
 */
export function createClient(): BrowserClient {
  if (!isSupabaseAuthConfigured()) {
    throw new Error(
      "Supabase Auth belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }
  if (!browserClient) {
    browserClient = createBrowserClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
    );
  }
  return browserClient;
}
