/**
 * Konfigurasi Supabase Auth yang aman dipakai di browser dan server.
 *
 * Hanya variabel NEXT_PUBLIC_* yang boleh dibaca di sini. Jangan pernah
 * menambahkan secret key Supabase ke file ini.
 */

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")
  .trim()
  .replace(/\/+$/, "");

export const SUPABASE_PUBLISHABLE_KEY = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ""
).trim();

export function isSupabaseAuthConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
}
