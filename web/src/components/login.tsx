"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Eye,
  EyeOff,
  LogIn,
  Mail,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UserPlus,
} from "lucide-react";
import { friendlyAuthError } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, Field, cn, inputClass } from "./ui";

type Mode = "login" | "signup";

const MIN_PASSWORD = 8;

function emailLooksValid(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export function LoginView({
  configured,
  autoConfirm,
  initialMode,
  nextPath,
  initialError,
  supabaseHost,
}: {
  configured: boolean;
  autoConfirm: boolean;
  initialMode: Mode;
  nextPath: string;
  initialError: string | null;
  supabaseHost: string | null;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    const params = new URLSearchParams(hash);
    const raw = params.get("error_description") ?? params.get("error");
    if (raw) {
      setError(friendlyAuthError(raw));
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
    }
  }, []);

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setError(null);
    setNotice(null);
    setAwaitingConfirmation(false);
    setPassword("");
    setConfirm("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!configured) {
      setError(
        "Login belum siap. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY di web/.env, lalu restart server.",
      );
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim().replace(/\s+/g, " ");

    if (mode === "signup" && cleanName.length < 2) {
      setError("Nama minimal 2 karakter.");
      return;
    }
    if (!emailLooksValid(cleanEmail)) {
      setError("Format email tidak valid.");
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setError(`Password minimal ${MIN_PASSWORD} karakter.`);
      return;
    }
    if (mode === "signup" && password !== confirm) {
      setError("Konfirmasi password belum sama.");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      if (mode === "login") {
        const supabase = createClient();
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInError) {
          setError(friendlyAuthError(signInError.message));
          setAwaitingConfirmation(/not confirmed/i.test(signInError.message));
          return;
        }
        window.location.assign(nextPath);
        return;
      }

      if (autoConfirm) {
        const response = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cleanName,
            email: cleanEmail,
            password,
          }),
        });
        const body = (await response.json().catch(() => null)) as {
          message?: string;
          needsLogin?: boolean;
        } | null;
        if (!response.ok) {
          setError(body?.message ?? "Pendaftaran gagal. Coba lagi.");
          return;
        }
        if (body?.needsLogin) {
          setMode("login");
          setPassword("");
          setConfirm("");
          setAwaitingConfirmation(false);
          setNotice(body.message ?? "Akun dibuat. Silakan masuk.");
          return;
        }
        window.location.assign(nextPath);
        return;
      }

      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: cleanName },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (signUpError) {
        setError(friendlyAuthError(signUpError.message));
        return;
      }
      if (data.session) {
        window.location.assign(nextPath);
        return;
      }
      setNotice(
        `Akun dibuat. Kami mengirim tautan konfirmasi ke ${cleanEmail}. Buka email itu, klik tautannya, lalu masuk kembali.`,
      );
      setAwaitingConfirmation(true);
    } catch (caught) {
      setError(
        friendlyAuthError(
          caught instanceof Error ? caught.message : "Terjadi kesalahan.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (!configured) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!emailLooksValid(cleanEmail)) {
      setError("Isi email terlebih dahulu.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: cleanEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (resendError) {
        setError(friendlyAuthError(resendError.message));
        return;
      }
      setNotice(`Email konfirmasi dikirim ulang ke ${cleanEmail}.`);
      setAwaitingConfirmation(true);
    } catch (caught) {
      setError(
        friendlyAuthError(
          caught instanceof Error ? caught.message : "Gagal mengirim email.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-bg">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(900px 520px at 12% -8%, rgba(200,255,61,0.16), transparent 62%), radial-gradient(760px 480px at 92% 8%, rgba(76,201,240,0.10), transparent 64%), radial-gradient(620px 420px at 68% 108%, rgba(167,139,250,0.09), transparent 66%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.055]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(232,238,245,0.7) 1px, transparent 1px), linear-gradient(90deg, rgba(232,238,245,0.7) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "linear-gradient(to bottom, black, transparent 82%)",
        }}
      />

      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-5 py-10 sm:px-8 lg:grid lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:gap-14 lg:py-16">
        <section className="mb-10 lg:mb-0">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-volt text-on-volt shadow-[0_0_28px_rgba(200,255,61,0.22)]">
              <Activity className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight text-text">
                Performance Hub
              </p>
              <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-muted">
                Analyze Your Training
              </p>
            </div>
          </div>

          <p className="mt-9 inline-flex items-center gap-1.5 rounded-full border border-volt/25 bg-volt/8 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-volt">
            <Sparkles className="h-3 w-3" />
            Skripsi Teknik Informatika
          </p>

          <h1 className="mt-4 max-w-xl text-4xl font-semibold leading-[1.05] tracking-tight text-text sm:text-5xl lg:text-[3.35rem]">
            Latihan yang terukur,
            <span className="block text-volt">setiap hari.</span>
          </h1>
          <p className="mt-5 max-w-lg text-sm leading-relaxed text-muted sm:text-base">
            Performance Hub menyusun jadwal lari harian dan periodisasi lomba
            dari data Strava, beban latihan, serta aturan yang bisa diuji — bukan
            tebakan.
          </p>

          <ul className="mt-8 grid max-w-lg gap-2.5 sm:grid-cols-1">
            {[
              {
                icon: CalendarDays,
                title: "Jadwal harian 8 minggu",
                detail: "Easy run, long run, kualitas, dan hari istirahat.",
              },
              {
                icon: Activity,
                title: "Beban latihan & ACWR",
                detail: "CTL, ATL, dan monotoni dari aktivitas Strava.",
              },
              {
                icon: Sparkles,
                title: "AI Coach berkonteks",
                detail: "Saran mengikuti profil, rencana, dan beban terakhir.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.title}
                  className="flex items-start gap-3 rounded-xl border border-line/80 bg-surface/55 px-3.5 py-3 backdrop-blur-sm"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-volt/10 text-volt">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-text">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                      {item.detail}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="w-full lg:justify-self-end">
          <Card className="w-full max-w-md border-line/90 bg-surface/85 p-5 shadow-[0_30px_80px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  {mode === "login" ? "Masuk" : "Daftar"}
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight text-text">
                  {mode === "login"
                    ? "Selamat datang kembali"
                    : "Buat akun baru"}
                </h2>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full border border-line bg-surface-high px-2.5 py-1 text-[10px] font-semibold text-muted">
                Email + password
              </span>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-muted">
              {mode === "login"
                ? "Masuk dengan email dan password. Data latihan tersimpan di cloud dan bisa dibuka di perangkat lain."
                : "Daftar sekali untuk menyimpan profil, rencana, dan riwayat latihan di cloud. Setelah itu kamu bisa masuk dari perangkat mana pun."}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-high/60 p-1">
              {(
                [
                  ["login", "Masuk"],
                  ["signup", "Daftar"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => switchMode(value)}
                  className={cn(
                    "h-9 rounded-lg text-xs font-semibold transition",
                    mode === value
                      ? "bg-volt text-on-volt"
                      : "text-muted hover:text-text",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {error ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-3"
              >
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-danger">{error}</p>
                  {awaitingConfirmation && !autoConfirm ? (
                    <button
                      type="button"
                      onClick={resendConfirmation}
                      disabled={busy}
                      className="mt-1.5 text-[11px] font-semibold text-danger underline decoration-danger/40 underline-offset-2 disabled:opacity-60"
                    >
                      Kirim ulang email konfirmasi
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {notice ? (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-ok/35 bg-ok/10 px-3.5 py-3"
              >
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-ok">{notice}</p>
                  {awaitingConfirmation ? (
                    <button
                      type="button"
                      onClick={resendConfirmation}
                      disabled={busy}
                      className="mt-1.5 text-[11px] font-semibold text-ok underline decoration-ok/40 underline-offset-2 disabled:opacity-60"
                    >
                      Kirim ulang email konfirmasi
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {!configured ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-warn/35 bg-warn/10 px-3.5 py-3">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                <div className="text-xs leading-relaxed text-muted">
                  <p className="font-semibold text-warn">
                    Login belum dikonfigurasi
                  </p>
                  <p className="mt-1">
                    Isi{" "}
                    <code className="rounded bg-black/25 px-1 py-0.5 font-mono text-[10px] text-text">
                      NEXT_PUBLIC_SUPABASE_URL
                    </code>{" "}
                    dan{" "}
                    <code className="rounded bg-black/25 px-1 py-0.5 font-mono text-[10px] text-text">
                      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
                    </code>{" "}
                    di <span className="font-mono text-[10px]">web/.env</span>,
                    lalu restart server.
                  </p>
                </div>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              {mode === "signup" ? (
                <Field label="Nama">
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Nama yang tampil di aplikasi"
                    autoComplete="name"
                    maxLength={80}
                    className={inputClass}
                  />
                </Field>
              ) : null}

              <Field label="Email">
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nama@email.com"
                  autoComplete="email"
                  inputMode="email"
                  required
                  className={inputClass}
                />
              </Field>

              <Field
                label="Password"
                hint={
                  mode === "signup"
                    ? `Minimal ${MIN_PASSWORD} karakter.`
                    : undefined
                }
              >
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••"
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    required
                    minLength={MIN_PASSWORD}
                    className={cn(inputClass, "pr-11")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={
                      showPassword ? "Sembunyikan password" : "Tampilkan password"
                    }
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted transition hover:text-text"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </Field>

              {mode === "signup" ? (
                <Field label="Ulangi password">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    placeholder="Ketik ulang password"
                    autoComplete="new-password"
                    required
                    minLength={MIN_PASSWORD}
                    className={inputClass}
                  />
                </Field>
              ) : null}

              <Button
                type="submit"
                busy={busy}
                label={
                  mode === "login"
                    ? busy
                      ? "Memeriksa…"
                      : "Masuk"
                    : busy
                      ? "Mendaftarkan…"
                      : "Buat akun"
                }
                icon={
                  mode === "login" ? (
                    <LogIn className="h-4 w-4" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )
                }
                className="h-12 w-full"
              />

              {mode === "signup" ? (
                <p className="text-center text-[11px] leading-relaxed text-muted">
                  {autoConfirm
                    ? "Akun langsung aktif setelah mendaftar."
                    : "Kami akan mengirim email konfirmasi sebelum akun bisa dipakai."}
                </p>
              ) : null}
            </form>

            <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
              {mode === "login" ? (
                <>
                  Belum punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className="font-semibold text-volt underline decoration-volt/35 underline-offset-2"
                  >
                    Daftar sekarang
                  </button>
                </>
              ) : (
                <>
                  Sudah punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="font-semibold text-volt underline decoration-volt/35 underline-offset-2"
                  >
                    Masuk
                  </button>
                </>
              )}
            </p>

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-line" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                atau
              </span>
              <span className="h-px flex-1 bg-line" />
            </div>

            <form action="/api/auth/guest" method="post">
              <button
                type="submit"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface-high px-4 text-sm font-semibold text-text transition hover:border-muted/60 hover:bg-surface-plus"
              >
                <ArrowRight className="h-4 w-4 text-muted" />
                Lanjut sebagai tamu
              </button>
            </form>
            <p className="mt-2 text-center text-[11px] leading-relaxed text-muted">
              Mode tamu menyimpan data hanya di browser ini. Masuk atau daftar
              untuk sinkronisasi antar perangkat.
            </p>

            <div className="mt-5 flex items-start gap-2 border-t border-line pt-4 text-[11px] leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
              <p>
                Password dikelola Supabase Auth dan tidak pernah disimpan oleh
                aplikasi. Data latihan disinkronkan ke cloud
                {supabaseHost ? (
                  <>
                    {" "}
                    pada project{" "}
                    <span className="font-mono text-[10px] text-text">
                      {supabaseHost}
                    </span>
                  </>
                ) : null}
                .
              </p>
            </div>
          </Card>

          <p className="mx-auto mt-4 max-w-md text-center text-[10px] leading-relaxed text-muted/80">
            Rencana latihan adalah saran berbasis aturan, bukan pengganti
            pelatih bersertifikat atau tenaga medis.
          </p>
        </section>
      </div>
    </main>
  );
}
