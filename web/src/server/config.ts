import path from "node:path";
import { AppError } from "./http";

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

function firstHeader(value: string | null): string {
  return value?.split(",")[0]?.trim() ?? "";
}

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"]);

function hostnameOf(value: string): string {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isLocalBase(value: string): boolean {
  return LOCAL_HOSTNAMES.has(hostnameOf(value));
}

/**
 * URL publik aplikasi yang aman dipakai untuk redirect dan tautan balik.
 *
 * `request.url` di Next.js memakai host internal server (misalnya
 * localhost:3000 atau 0.0.0.0:3000), bukan host yang dipakai pengunjung.
 * Karena itu host diambil dari header Host / X-Forwarded-Host supaya tautan
 * tetap benar saat aplikasi dibuka dari HP lewat Wi-Fi maupun dari domain
 * publik (Vercel).
 */
export function baseUrlFrom(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = firstHeader(request.headers.get("x-forwarded-host"));
  const host = forwardedHost || request.headers.get("host")?.trim() || url.host;
  const forwardedProto = firstHeader(request.headers.get("x-forwarded-proto"));
  const protocol = forwardedProto || url.protocol.replace(/:$/, "") || "http";
  const requestBase = `${protocol}://${host}`;

  const configured = read("PUBLIC_BASE_URL").replace(/\/+$/, "");
  if (!configured) return requestBase;
  if (!hostnameOf(configured)) return requestBase;

  // PUBLIC_BASE_URL lokal hanya masuk akal sebagai penanda pengembangan.
  // Selalu pakai origin yang benar-benar dipakai pengunjung (localhost:3000,
  // IP LAN, atau domain publik) agar redirect tidak salah alamat.
  if (isLocalBase(configured)) return requestBase;

  return configured;
}

export function requireStravaConfig() {
  const missing: string[] = [];
  if (!serverConfig.stravaClientId) missing.push("STRAVA_CLIENT_ID");
  if (!serverConfig.stravaClientSecret) missing.push("STRAVA_CLIENT_SECRET");
  if (missing.length > 0) {
    throw new AppError(
      503,
      "STRAVA_NOT_CONFIGURED",
      `Konfigurasi Strava belum lengkap: ${missing.join(", ")}. ` +
        "Tambahkan sebagai environment variable di server (mis. Vercel → Settings → Environment Variables), lalu redeploy.",
    );
  }
  return {
    clientId: serverConfig.stravaClientId,
    clientSecret: serverConfig.stravaClientSecret,
  };
}
