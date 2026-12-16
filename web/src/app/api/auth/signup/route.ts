import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { serverConfig } from "@/server/config";

/**
 * Pendaftaran akun email/password.
 *
 * Memakai Supabase Admin API dengan secret key agar akun langsung aktif
 * (email_confirm: true) untuk kebutuhan demo/skripsi. Route ini hanya bisa
 * dipakai bila AUTH_AUTO_CONFIRM=1 dan SUPABASE_SECRET_KEY tersedia; untuk
 * produksi biarkan nonaktif dan pakai alur konfirmasi email standar.
 *
 * Setelah akun dibuat, route langsung membuat sesi cookie lewat
 * signInWithPassword sehingga pengguna tidak perlu mengisi ulang.
 */

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 72;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const attempts = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (attempts.get(ip) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) {
    attempts.set(ip, recent);
    return true;
  }
  recent.push(now);
  attempts.set(ip, recent);

  if (attempts.size > 2000) {
    for (const [key, times] of attempts) {
      if (!times.some((time) => now - time < WINDOW_MS)) attempts.delete(key);
    }
  }
  return false;
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

function emailLooksValid(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function json(message: string, status: number) {
  return NextResponse.json({ message }, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  if (!serverConfig.authAutoConfirm) {
    return json(
      "Pendaftaran langsung sedang dinonaktifkan. Gunakan formulir Daftar standar.",
      403,
    );
  }
  if (isRateLimited(clientIp(request))) {
    return json("Terlalu banyak percobaan mendaftar. Tunggu 10 menit lalu coba lagi.", 429);
  }

  const body = (await request.json().catch(() => null)) as {
    name?: unknown;
    email?: unknown;
    password?: unknown;
  } | null;
  if (!body) return json("Permintaan tidak valid.", 400);

  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (name.length < 2 || name.length > 80) {
    return json("Nama harus 2–80 karakter.", 400);
  }
  if (email.length > 254 || !emailLooksValid(email)) {
    return json("Format email tidak valid.", 400);
  }
  if (password.length < MIN_PASSWORD) {
    return json(`Password minimal ${MIN_PASSWORD} karakter.`, 400);
  }
  if (password.length > MAX_PASSWORD) {
    return json(`Password maksimal ${MAX_PASSWORD} karakter.`, 400);
  }

  const base = serverConfig.supabaseUrl;
  const secret = serverConfig.supabaseSecretKey;

  let created: Response;
  try {
    created = await fetch(`${base}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: secret,
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name },
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return json("Tidak bisa menghubungi Supabase. Coba lagi sebentar lagi.", 502);
  }

  if (!created.ok) {
    const raw = await created.text();
    let detail: { code?: string; error_code?: string; msg?: string; message?: string; error_description?: string } = {};
    try {
      detail = raw ? JSON.parse(raw) : {};
    } catch {
      detail = {};
    }
    const code = String(detail.code ?? detail.error_code ?? "");
    const message = String(
      detail.msg ?? detail.message ?? detail.error_description ?? raw,
    );

    if (
      code === "email_exists" ||
      code === "user_already_exists" ||
      /already registered|already exists|already been registered/i.test(message)
    ) {
      return json("Email sudah terdaftar. Coba masuk dengan akun itu.", 409);
    }
    if (code === "weak_password" || /weak password|password.*(short|at least)/i.test(message)) {
      return json(`Password terlalu lemah. Gunakan minimal ${MIN_PASSWORD} karakter.`, 400);
    }
    if (/rate limit|too many/i.test(message)) {
      return json("Terlalu banyak permintaan ke Supabase. Tunggu sebentar lalu coba lagi.", 429);
    }
    if (code === "signup_disabled") {
      return json("Pendaftaran akun sedang dinonaktifkan di Supabase.", 403);
    }

    console.error("[auth] Gagal membuat akun:", created.status, message);
    return json("Pendaftaran gagal. Coba lagi atau hubungi pengelola aplikasi.", 502);
  }

  // Buat sesi langsung agar pengguna tidak perlu login ulang.
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      console.warn("[auth] Akun dibuat tetapi sesi gagal dibuat:", error.message);
      return NextResponse.json(
        {
          ok: true,
          needsLogin: true,
          message: "Akun berhasil dibuat. Silakan masuk dengan email dan password tadi.",
        },
        { status: 201, headers: { "cache-control": "no-store" } },
      );
    }

    (await cookies()).set("ph_guest", "", { maxAge: 0, path: "/" });
    return NextResponse.json(
      { ok: true },
      { status: 201, headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    console.error("[auth] Gagal membuat sesi setelah daftar:", error);
    return NextResponse.json(
      {
        ok: true,
        needsLogin: true,
        message: "Akun berhasil dibuat. Silakan masuk dengan email dan password tadi.",
      },
      { status: 201, headers: { "cache-control": "no-store" } },
    );
  }
}
