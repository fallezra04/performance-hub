import { isSupabaseAuthConfigured, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

/**
 * Cek cepat apakah provider Google sudah diaktifkan di project Supabase.
 *
 * Endpoint /auth/v1/settings bersifat publik dan hanya butuh publishable key.
 * Hasilnya dipakai halaman login untuk menampilkan instruksi sebelum pengguna
 * menekan tombol. Bila jaringan gagal, kembalikan null agar tombol tetap bisa
 * dicoba dan error ditangani seperti biasa.
 */
export async function getGoogleProviderStatus(): Promise<boolean | null> {
  if (!isSupabaseAuthConfigured()) return false;

  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      external?: Record<string, unknown>;
    };
    return data.external?.google === true;
  } catch {
    return null;
  }
}
