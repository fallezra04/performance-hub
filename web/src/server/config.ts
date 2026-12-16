import path from "node:path";

function read(name: string, fallback = ""): string {
  const raw = process.env[name];
  return raw === undefined || raw.trim() === "" ? fallback : raw.trim();
}

export const serverConfig = {
  get stravaClientId() {
    return read("STRAVA_CLIENT_ID");
  },
  get stravaClientSecret() {
    return read("STRAVA_CLIENT_SECRET");
  },
  get geminiApiKey() {
    return read("GEMINI_API_KEY");
  },
  get geminiModel() {
    return read("GEMINI_MODEL", "gemini-3.5-flash-lite");
  },
  get mockAi() {
    return read("MOCK_AI", "0") === "1";
  },
  get dataDir() {
    const value = read("DATA_DIR", "./.data");
    return path.isAbsolute(value)
      ? value
      : path.resolve(/* turbopackIgnore: true */ process.cwd(), value);
  },
  get aiMode(): "mock" | "configured" | "disabled" {
    if (this.mockAi) return "mock";
    return this.geminiApiKey ? "configured" : "disabled";
  },
  get hasStrava() {
    return Boolean(this.stravaClientId && this.stravaClientSecret);
  },
  get supabaseUrl() {
    return read("SUPABASE_URL", read("NEXT_PUBLIC_SUPABASE_URL")).replace(
      /\/+$/,
      "",
    );
  },
  get supabasePublishableKey() {
    return read(
      "SUPABASE_PUBLISHABLE_KEY",
      read("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    );
  },
  /** Hanya untuk server. Jangan pernah diekspos sebagai NEXT_PUBLIC_*. */
  get supabaseSecretKey() {
    return read("SUPABASE_SECRET_KEY");
  },
  /** Reserved untuk verifikasi JWT Supabase Auth (belum dipakai). */
  get supabaseJwksUrl() {
    return read("SUPABASE_JWKS_URL");
  },
  get hasSupabase() {
    return Boolean(this.supabaseUrl && this.supabaseSecretKey);
  },
  /**
   * Pendaftaran email/password langsung aktif tanpa email konfirmasi.
   * Hanya dipakai bila secret key tersedia di server. Untuk produksi,
   * biarkan "0" agar Supabase mengirim email konfirmasi standar.
   */
  get authAutoConfirm() {
    const raw = read("AUTH_AUTO_CONFIRM", "0").toLowerCase();
    return (
      (raw === "1" || raw === "true") &&
      Boolean(this.supabaseUrl && this.supabaseSecretKey)
    );
  },
};

export function baseUrlFrom(request: Request): string {
  const configured = read("PUBLIC_BASE_URL").replace(/\/+$/, "");
  if (configured) return configured;
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

export function requireStravaConfig() {
  const missing: string[] = [];
  if (!serverConfig.stravaClientId) missing.push("STRAVA_CLIENT_ID");
  if (!serverConfig.stravaClientSecret) missing.push("STRAVA_CLIENT_SECRET");
  if (missing.length > 0) {
    throw new Error(`Konfigurasi Strava belum lengkap: ${missing.join(", ")}`);
  }
  return {
    clientId: serverConfig.stravaClientId,
    clientSecret: serverConfig.stravaClientSecret,
  };
}
