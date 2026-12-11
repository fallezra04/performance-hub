"use client";

import {
  ArrowRight,
  Check,
  FlaskConical,
  Link2,
  RefreshCw,
  Server,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { GOALS, MODE_META } from "@/lib/domain";
import { formatDateLong } from "@/lib/format";
import type { AthleteProfile } from "@/lib/types";
import { Button, Card, Pill } from "./ui";

const STEPS = [
  {
    title: "Buka halaman izin Strava",
    body: "Anda diarahkan ke Strava. Login lalu setujui akses baca aktivitas.",
  },
  {
    title: "Kembali otomatis",
    body: "Setelah disetujui, browser kembali ke aplikasi dan aktivitas langsung ditarik.",
  },
  {
    title: "Sinkronkan kapan saja",
    body: "Gunakan tombol sinkron di sidebar atau bilah atas untuk data terbaru.",
  },
];

export function Connect({
  profile,
  health,
  checking,
  demoLoading,
  onConnect,
  onCheckStatus,
  onUseDemo,
}: {
  profile: AthleteProfile;
  health: boolean | null;
  checking: boolean;
  demoLoading: boolean;
  onConnect: () => void;
  onCheckStatus: () => void;
  onUseDemo: () => void;
}) {
  return (
    <div className="min-h-screen bg-bg">
      <div className="mx-auto w-full max-w-2xl px-5 py-10 sm:px-8 sm:py-16">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-volt text-on-volt">
            <Zap className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold text-text">Performance Hub</p>
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">
              Analyze Your Training
            </p>
          </div>
        </div>

        <h1 className="mt-8 text-3xl font-semibold tracking-tight text-text">
          Hampir selesai, {profile.name}.
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
          Performance Hub membaca riwayat lari dari Strava untuk menghitung beban,
          ACWR, dan kesiapan harian. Tidak ada data yang ditulis balik ke Strava.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                <Server className="h-3.5 w-3.5" />
                Server
              </span>
              <Pill
                label={
                  health == null ? "memeriksa…" : health ? "aktif" : "tidak terjangkau"
                }
                tone={health == null ? "muted" : health ? "ok" : "danger"}
              />
            </div>
            <p className="mt-2.5 font-mono text-xs text-text">/api</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              API routes Next.js. Kunci Strava dan Gemini tetap di sisi server.
            </p>
          </Card>

          <Card className="p-4">
            <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
              <ShieldCheck className="h-3.5 w-3.5" />
              Privasi
            </span>
            <p className="mt-2.5 text-sm font-medium text-text">Read-only ke Strava</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Hanya scope <span className="font-mono">read,activity:read_all</span>.
              Riwayat latihan disimpan di browser ini.
            </p>
          </Card>
        </div>

        <Card className="mt-4 p-5">
          <div className="space-y-4">
            {STEPS.map((step, index) => (
              <div key={step.title} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-volt/12 text-[10px] font-bold text-volt">
                  {index + 1}
                </span>
                <div>
                  <p className="text-sm font-semibold text-text">{step.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{step.body}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="mt-5 space-y-2.5">
          <Button
            label="Hubungkan Strava"
            icon={<Link2 className="h-4 w-4" />}
            onClick={onConnect}
            className="w-full"
          />
          <Button
            label="Sudah memberi izin, cek status"
            variant="secondary"
            icon={<RefreshCw className="h-4 w-4" />}
            busy={checking}
            onClick={onCheckStatus}
            className="w-full"
          />
        </div>

        <Card className="mt-5 p-5">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-violet" />
            <p className="text-sm font-semibold text-text">Tanpa akun Strava?</p>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Mode demo mengisi 12 minggu data lari sintetis supaya alur rencana,
            grafik beban, dan AI coach bisa diuji tanpa kredensial Strava.
          </p>
          <Button
            label="Pakai data demo"
            variant="secondary"
            icon={<Check className="h-4 w-4" />}
            busy={demoLoading}
            onClick={onUseDemo}
            className="mt-4 w-full"
          />
        </Card>

        <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-[11px] leading-relaxed text-muted">
            {MODE_META[profile.mode].label} ·{" "}
            <span className="text-text">{GOALS[profile.goal].label}</span>
            {profile.raceDate ? ` · ${formatDateLong(profile.raceDate)}` : ""}
          </p>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
        </div>
      </div>
    </div>
  );
}
