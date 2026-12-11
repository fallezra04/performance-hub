export interface Viewer {
  userId: string | null;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  isGuest: boolean;
}

export const guestViewer: Viewer = {
  userId: null,
  email: null,
  name: null,
  avatarUrl: null,
  isGuest: true,
};

export function viewerDisplayName(viewer: Viewer, fallback = "Atlet"): string {
  return viewer.name ?? viewer.email?.split("@")[0] ?? fallback;
}

/** Ubah pesan teknis Supabase/Google menjadi kalimat yang bisa ditindaklanjuti. */
export function friendlyAuthError(raw: string | null | undefined): string {
  const text = (raw ?? "").trim();
  const lower = text.toLowerCase();

  if (!text) return "Login Google gagal. Coba lagi.";

  if (
    lower.includes("provider is not enabled") ||
    lower.includes("unsupported provider") ||
    lower.includes("provider not enabled")
  ) {
    return "Provider Google belum diaktifkan di Supabase. Aktifkan di Authentication → Providers → Google, lalu coba lagi.";
  }
  if (lower.includes("missing oauth secret") || lower.includes("invalid_client")) {
    return "Client ID atau Client Secret Google belum benar. Periksa pengaturan provider Google di Supabase.";
  }
  if (lower.includes("redirect_uri_mismatch")) {
    return "Redirect URI Google tidak cocok. Tambahkan https://<project-ref>.supabase.co/auth/v1/callback di Google Cloud Console.";
  }
  if (
    lower.includes("code verifier") ||
    lower.includes("code_verifier") ||
    lower.includes("both auth code and code verifier")
  ) {
    return "Sesi login kedaluwarsa. Muat ulang halaman login lalu coba lagi.";
  }
  if (lower.includes("access_denied")) {
    return "Izin Google dibatalkan. Kamu bisa mencoba lagi atau masuk sebagai tamu.";
  }
  if (lower.includes("network") || lower.includes("fetch")) {
    return "Tidak bisa menghubungi Supabase. Periksa koneksi internet lalu coba lagi.";
  }

  return text;
}

/** Hanya izinkan tujuan internal agar parameter next tidak bisa dipakai open redirect. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value) return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  if (value.startsWith("/login") || value.startsWith("/auth")) return "/";
  return value;
}
