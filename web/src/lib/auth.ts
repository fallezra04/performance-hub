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

/** Ubah pesan teknis Supabase menjadi kalimat yang bisa ditindaklanjuti. */
export function friendlyAuthError(raw: string | null | undefined): string {
  const text = (raw ?? "").trim();
  const lower = text.toLowerCase();

  if (!text) return "Autentikasi gagal. Coba lagi.";

  if (
    lower.includes("invalid login credentials") ||
    lower.includes("invalid credentials") ||
    lower.includes("invalid_grant") ||
    lower.includes("email or password")
  ) {
    return "Email atau password salah.";
  }
  if (lower.includes("email not confirmed") || lower.includes("not confirmed")) {
    return "Email belum dikonfirmasi. Cek kotak masuk, klik tautan konfirmasi, lalu masuk lagi.";
  }
  if (
    lower.includes("user already registered") ||
    lower.includes("already been registered") ||
    lower.includes("email exists") ||
    lower.includes("user_already_exists")
  ) {
    return "Email sudah terdaftar. Coba masuk dengan akun itu.";
  }
  if (
    lower.includes("weak password") ||
    lower.includes("password should be at least") ||
    lower.includes("password is too short")
  ) {
    return "Password terlalu lemah. Gunakan minimal 8 karakter.";
  }
  if (lower.includes("signup is disabled") || lower.includes("signups not allowed")) {
    return "Pendaftaran akun sedang dinonaktifkan.";
  }
  if (
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("over_email_send_rate_limit")
  ) {
    return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  }
  if (
    lower.includes("unable to validate email") ||
    lower.includes("invalid email") ||
    (lower.includes("email address") && lower.includes("invalid"))
  ) {
    return "Format email tidak valid.";
  }
  if (lower.includes("email provider is disabled") || lower.includes("email logins are disabled")) {
    return "Login email belum diaktifkan di Supabase.";
  }
  if (
    lower.includes("token has expired") ||
    lower.includes("otp expired") ||
    lower.includes("invalid or has expired")
  ) {
    return "Tautan atau kode sudah kedaluwarsa. Minta email konfirmasi baru lalu coba lagi.";
  }
  if (
    lower.includes("code verifier") ||
    lower.includes("code_verifier") ||
    lower.includes("both auth code and code verifier")
  ) {
    return "Sesi konfirmasi kedaluwarsa. Buka tautan email di browser yang sama, atau masuk ulang lalu minta email baru.";
  }
  if (lower.includes("access_denied")) {
    return "Izin masuk dibatalkan.";
  }
  if (
    lower.includes("provider is not enabled") ||
    lower.includes("unsupported provider")
  ) {
    return "Metode login itu belum diaktifkan di Supabase.";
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
