"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Loader2,
  Mail,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { friendlyAuthError, type Viewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";
import { Card, cn } from "./ui";

function GoogleMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.7-.06-1.38-.18-2.03H12v3.84h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.32 2.98-7.33Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.97-.9 6.63-2.44l-3.24-2.5c-.9.6-2.05.96-3.39.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.58A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.41 13.9A6 6 0 0 1 6.1 12c0-.66.11-1.3.31-1.9V7.52H3.06A10 10 0 0 0 2 12c0 1.61.39 3.14 1.06 4.48l3.35-2.58Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.63 9.63 0 0 0 12 2a10 10 0 0 0-8.94 5.52l3.35 2.58C7.2 7.74 9.4 5.98 12 5.98Z"
      />
    </svg>
  );
}

export function LoginView({
  configured,
  googleEnabled,
  initialError,
  supabaseHost,
}: {
  configured: boolean;
  googleEnabled: boolean | null;
  initialError: string | null;
  supabaseHost: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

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

  async function handleGoogle() {
    if (!configured) {
      setError(
        "Login Google belum siap. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, lalu aktifkan provider Google di Supabase.",
      );
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: { prompt: "select_account" },
        },
      });

      if (oauthError) {
        setError(friendlyAuthError(oauthError.message));
        setBusy(false);
      }
      // Bila berhasil, browser langsung diarahkan ke halaman izin Google.
    } catch (caught) {
      setError(
        friendlyAuthError(
          caught instanceof Error ? caught.message : "Login Google gagal.",
        ),
      );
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
          maskImage:
            "linear-gradient(to bottom, black, transparent 82%)",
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
                  Masuk
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight text-text">
                  Selamat datang kembali
                </h2>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full border border-line bg-surface-high px-2.5 py-1 text-[10px] font-semibold text-muted">
                1 akun
              </span>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-muted">
              Pakai Google supaya data latihan dipisahkan per akun di browser
              ini. Tidak perlu membuat password baru.
            </p>

            {error ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-3">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                <p className="text-xs leading-relaxed text-danger">{error}</p>
              </div>
            ) : null}

            {!configured ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-warn/35 bg-warn/10 px-3.5 py-3">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                <div className="text-xs leading-relaxed text-muted">
                  <p className="font-semibold text-warn">
                    Login Google belum dikonfigurasi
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
                    lalu aktifkan provider Google di Supabase.
                  </p>
                </div>
              </div>
            ) : null}

            {configured && googleEnabled === false ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-warn/35 bg-warn/10 px-3.5 py-3">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                <div className="text-xs leading-relaxed text-muted">
                  <p className="font-semibold text-warn">
                    Provider Google belum diaktifkan di Supabase
                  </p>
                  <p className="mt-1">
                    Buka Dashboard Supabase →{" "}
                    <span className="text-text">Authentication → Providers → Google</span>,
                    isi Client ID dan Client Secret dari Google Cloud Console,
                    lalu muat ulang halaman ini.
                  </p>
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy || !configured || googleEnabled === false}
              className={cn(
                "mt-5 flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-white px-4 text-sm font-semibold text-[#1f1f1f] transition",
                "hover:bg-[#f1f3f4] active:bg-[#e8eaed]",
                "disabled:cursor-not-allowed disabled:opacity-55",
              )}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GoogleMark className="h-5 w-5" />
              )}
              {googleEnabled === false
                ? "Google belum diaktifkan"
                : busy
                  ? "Mengalihkan ke Google…"
                  : "Lanjutkan dengan Google"}
              {!busy && googleEnabled !== false ? (
                <ArrowRight className="ml-0.5 h-4 w-4" />
              ) : null}
            </button>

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
                <Mail className="h-4 w-4 text-muted" />
                Lanjut sebagai tamu
              </button>
            </form>
            <p className="mt-2 text-center text-[11px] leading-relaxed text-muted">
              Mode tamu menyimpan data hanya di browser ini. Kamu bisa masuk
              dengan Google kapan saja dari Pengaturan.
            </p>

            <div className="mt-5 flex items-start gap-2 border-t border-line pt-4 text-[11px] leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
              <p>
                Sesi login disimpan sebagai cookie aman oleh Supabase. Data
                latihan tetap di localStorage browser
                {supabaseHost ? (
                  <>
                    {" "}
                    dan terhubung ke project{" "}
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
