"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useState,
  type ForwardedRef,
} from "react";
import {
  Cloud,
  CloudOff,
  Database,
  FlaskConical,
  HeartPulse,
  Link2,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { ModelPicker } from "./model-picker";
import {
  Button,
  Card,
  cn,
  Field,
  inputClass,
  Pill,
  SectionHeader,
  SelectPill,
  Spinner,
} from "./ui";
import { aiModelLabel } from "@/lib/ai-models";
import type { Viewer } from "@/lib/auth";
import type { CloudState } from "@/lib/cloud";
import { GOALS, GOAL_ORDER, MODE_META, sexLabel } from "@/lib/domain";
import { addDays, daysBetween, formatDateLong, isoDate, weekdayShort } from "@/lib/format";
import type { AthleteProfile, GoalDistance, PlanMode, Sex } from "@/lib/types";

function parseTargetTime(raw: string): number | null {
  const text = raw.trim();
  if (text === "") return null;
  const parts = text.split(":").map((part) => Number.parseInt(part.trim(), 10));
  if (parts.some((part) => !Number.isFinite(part))) return null;
  if (parts.length === 2) {
    const [first, second] = parts;
    if (first <= 0 || second < 0 || second > 59) return null;
    return first < 60 ? first * 60 + second : first * 3600 + second * 60;
  }
  if (parts.length === 3) {
    const [hours, minutes, seconds] = parts;
    if (hours < 0 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
      return null;
    }
    return hours * 3600 + minutes * 60 + seconds;
  }
  return null;
}

function formatTarget(seconds?: number | null): string {
  if (seconds == null || seconds <= 0) return "";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function sameDays(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].sort((x, y) => x - y);
  const right = [...b].sort((x, y) => x - y);
  return left.every((value, index) => value === right[index]);
}

export type SettingsViewHandle = {
  isDirty: () => boolean;
  save: () => boolean;
  discard: () => void;
};

function accountInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function formatSyncMoment(value: number | null): string {
  if (!value) return "Belum pernah";
  return new Date(value).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

type SettingsViewProps = {
  profile: AthleteProfile;
  viewer: Viewer;
  connected: boolean;
  health: boolean | null;
  syncing: boolean;
  model: string;
  cloudEnabled: boolean;
  cloudState: CloudState;
  cloudError: string | null;
  lastCloudSync: number | null;
  onCloudSync: () => void;
  onSync: () => void;
  onSave: (profile: AthleteProfile, model: string) => void;
  onReconnect: () => void;
  onDisconnect: () => void;
  onUseDemo: () => void;
  onReset: () => void;
};

export const SettingsView = forwardRef<SettingsViewHandle, SettingsViewProps>(
  SettingsViewInner,
);

function SettingsViewInner(
  {
    profile,
    viewer,
    connected,
    health,
    syncing,
    model,
    cloudEnabled,
    cloudState,
    cloudError,
    lastCloudSync,
    onCloudSync,
    onSync,
    onSave,
    onReconnect,
    onDisconnect,
    onUseDemo,
    onReset,
  }: SettingsViewProps,
  ref: ForwardedRef<SettingsViewHandle>,
) {
  const [name, setName] = useState(profile.name);
  const [age, setAge] = useState(String(profile.age));
  const [weight, setWeight] = useState(String(profile.weightKg));
  const [sex, setSex] = useState<Sex>(profile.sex);
  const [goal, setGoal] = useState<GoalDistance>(profile.goal);
  const [mode, setMode] = useState<PlanMode>(profile.mode);
  const [raceDate, setRaceDate] = useState(profile.raceDate ?? "");
  const [target, setTarget] = useState(formatTarget(profile.targetTimeSec));
  const [days, setDays] = useState<number[]>(profile.daysAvailable);
  const [injury, setInjury] = useState(profile.injuryNotes ?? "");
  const [maxHr, setMaxHr] = useState(profile.maxHr != null ? String(profile.maxHr) : "");
  const [restingHr, setRestingHr] = useState(
    profile.restingHr != null ? String(profile.restingHr) : "",
  );
  const [modelDraft, setModelDraft] = useState(model);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const weeks =
    mode === "race" && raceDate
      ? Math.max(0, Math.floor(daysBetween(new Date(), raceDate) / 7))
      : 0;

  const cloudTitle = !cloudEnabled
    ? "Mode tamu — data hanya di perangkat ini"
    : cloudState === "loading"
      ? "Memuat data dari cloud"
      : cloudState === "saving"
        ? "Menyimpan perubahan ke cloud"
        : cloudState === "error"
          ? "Sinkronisasi cloud tertunda"
          : "Data tersinkron di cloud";

  const cloudDetail = !cloudEnabled
    ? "Masuk atau daftar akun agar profil, rencana, dan riwayat latihan tersimpan di Supabase dan bisa dibuka di perangkat lain."
    : cloudState === "loading"
      ? "Mengambil data terbaru untuk akun ini."
      : cloudState === "saving"
        ? "Perubahan diunggah ke Supabase; browser tetap menyimpan cache lokal."
        : cloudState === "error"
          ? "Data tetap aman di perangkat ini dan akan dicoba lagi pada perubahan berikutnya."
          : "Data terbaru tersimpan di Supabase dan di-cache di perangkat ini.";

  const dirty =
    name !== profile.name ||
    age !== String(profile.age) ||
    weight !== String(profile.weightKg) ||
    sex !== profile.sex ||
    goal !== profile.goal ||
    mode !== profile.mode ||
    raceDate !== (profile.raceDate ?? "") ||
    target !== formatTarget(profile.targetTimeSec) ||
    !sameDays(days, profile.daysAvailable) ||
    injury !== (profile.injuryNotes ?? "") ||
    maxHr !== (profile.maxHr != null ? String(profile.maxHr) : "") ||
    restingHr !== (profile.restingHr != null ? String(profile.restingHr) : "") ||
    modelDraft !== model;

  function applyProfile(next: AthleteProfile) {
    setName(next.name);
    setAge(String(next.age));
    setWeight(String(next.weightKg));
    setSex(next.sex);
    setGoal(next.goal);
    setMode(next.mode);
    setRaceDate(next.raceDate ?? "");
    setTarget(formatTarget(next.targetTimeSec));
    setDays([...next.daysAvailable]);
    setInjury(next.injuryNotes ?? "");
    setMaxHr(next.maxHr != null ? String(next.maxHr) : "");
    setRestingHr(next.restingHr != null ? String(next.restingHr) : "");
    setError(null);
  }

  function discard() {
    applyProfile(profile);
    setModelDraft(model);
    setConfirmReset(false);
  }

  function save(): boolean {
    const parsedAge = Number.parseInt(age, 10);
    const parsedWeight = Number.parseFloat(weight.replace(",", "."));
    const parsedMax = maxHr.trim() === "" ? null : Number.parseInt(maxHr, 10);
    const parsedResting = restingHr.trim() === "" ? null : Number.parseInt(restingHr, 10);

    if (name.trim() === "") {
      setError("Nama tidak boleh kosong.");
      return false;
    }
    if (!Number.isFinite(parsedAge) || parsedAge < 12 || parsedAge > 90) {
      setError("Umur harus antara 12 dan 90.");
      return false;
    }
    if (!Number.isFinite(parsedWeight) || parsedWeight < 35 || parsedWeight > 150) {
      setError("Berat badan harus antara 35 dan 150 kg.");
      return false;
    }
    if (mode === "race") {
      if (!raceDate) {
        setError("Tanggal lomba wajib diisi untuk mode lomba.");
        return false;
      }
      if (target.trim() !== "" && parseTargetTime(target) == null) {
        setError("Format target waktu tidak valid. Contoh: 50:00 atau 1:45:00.");
        return false;
      }
    }
    if (days.length < 2) {
      setError("Pilih minimal 2 hari latihan.");
      return false;
    }
    if (mode === "race" && days.length > GOALS[goal].maxSessionsPerWeek + 1) {
      setError(
        `Untuk ${GOALS[goal].label}, pilih maksimal ${GOALS[goal].maxSessionsPerWeek + 1} hari.`,
      );
      return false;
    }
    if (parsedMax != null && (parsedMax < 120 || parsedMax > 230)) {
      setError("Max HR harus antara 120 dan 230 bpm.");
      return false;
    }
    if (parsedResting != null && (parsedResting < 30 || parsedResting > 110)) {
      setError("Resting HR harus antara 30 dan 110 bpm.");
      return false;
    }

    const next: AthleteProfile = {
      ...profile,
      name: name.trim(),
      age: parsedAge,
      weightKg: parsedWeight,
      sex,
      goal,
      mode,
      raceDate: mode === "race" ? raceDate : null,
      targetTimeSec: mode === "race" ? parseTargetTime(target) : null,
      daysAvailable: [...days].sort((a, b) => a - b),
      injuryNotes: injury.trim() === "" ? null : injury.trim(),
      maxHr: parsedMax,
      restingHr: parsedResting,
    };

    applyProfile(next);
    onSave(next, modelDraft);
    return true;
  }

  useImperativeHandle(ref, () => ({ isDirty: () => dirty, save, discard }));

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  return (
    <div className="space-y-5">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            Pengaturan
          </h1>
          {dirty ? <Pill label="Belum disimpan" tone="warn" /> : null}
        </div>
        <p className="mt-1 text-sm text-muted">
          Profil, koneksi Strava, dan data lokal. Perubahan baru berlaku setelah
          kamu menekan tombol simpan.
        </p>
      </header>

      <section>
        <SectionHeader title="Profil atlet" />
        <Card className="space-y-4 p-4">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            <UserRound className="h-3.5 w-3.5" />
            Data dasar
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nama panggilan">
              <input
                className={inputClass}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Umur">
                <input
                  className={inputClass}
                  value={age}
                  inputMode="numeric"
                  onChange={(event) => setAge(event.target.value)}
                />
              </Field>
              <Field label="Berat (kg)">
                <input
                  className={inputClass}
                  value={weight}
                  inputMode="decimal"
                  onChange={(event) => setWeight(event.target.value)}
                />
              </Field>
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              Jenis kelamin
            </p>
            <div className="flex gap-2">
              {(["male", "female"] as Sex[]).map((value) => (
                <SelectPill
                  key={value}
                  label={sexLabel(value)}
                  selected={sex === value}
                  onClick={() => setSex(value)}
                />
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Max HR (opsional)" hint="Kosongkan untuk estimasi 208 − 0.7 × umur.">
              <input
                className={inputClass}
                value={maxHr}
                inputMode="numeric"
                placeholder="otomatis"
                onChange={(event) => setMaxHr(event.target.value)}
              />
            </Field>
            <Field label="Resting HR (opsional)" hint="Dipakai untuk TRIMP bila tersedia.">
              <input
                className={inputClass}
                value={restingHr}
                inputMode="numeric"
                placeholder="60"
                onChange={(event) => setRestingHr(event.target.value)}
              />
            </Field>
          </div>
        </Card>
      </section>

      <section>
        <SectionHeader title="Mode & target" />
        <Card className="space-y-4 p-4">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              Mode latihan
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["daily", "race"] as PlanMode[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => {
                    setMode(value);
                    if (value === "race" && raceDate === "") {
                      setRaceDate(isoDate(addDays(new Date(), 84)));
                    }
                  }}
                  className={cn(
                    "rounded-xl border px-3.5 py-3 text-left transition",
                    mode === value
                      ? "border-volt bg-volt/10"
                      : "border-line bg-surface-high hover:border-muted/60",
                  )}
                >
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      mode === value ? "text-volt" : "text-text",
                    )}
                  >
                    {MODE_META[value].label}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    {MODE_META[value].description}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              {mode === "race" ? "Jarak lomba" : "Fokus jarak"}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GOAL_ORDER.map((value) => (
                <SelectPill
                  key={value}
                  label={GOALS[value].label}
                  selected={goal === value}
                  onClick={() => setGoal(value)}
                  className="justify-center"
                />
              ))}
            </div>
          </div>

          {mode === "race" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tanggal lomba" hint={`${weeks} minggu dari sekarang.`}>
                <input
                  type="date"
                  className={inputClass}
                  value={raceDate}
                  onChange={(event) => {
                    if (event.target.value) setRaceDate(event.target.value);
                  }}
                />
              </Field>
              <Field label="Target waktu (opsional)" hint="Contoh: 50:00 atau 1:45:00.">
                <input
                  className={inputClass}
                  value={target}
                  placeholder="50:00"
                  onChange={(event) => setTarget(event.target.value)}
                />
              </Field>
            </div>
          ) : (
            <Card className="bg-surface-high/40 p-3.5">
              <p className="text-xs leading-relaxed text-muted">
                Mode harian menyusun blok 8 minggu. Long run, sesi kualitas, dan
                hari istirahat otomatis, lalu setiap hari bisa diubah dari tab
                Rencana. Setelah tersimpan, buat ulang jadwal agar perubahan
                mode dan hari latihan dipakai.
              </p>
            </Card>
          )}

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              Hari latihan
            </p>
            <div className="grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                const selected = days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setDays((current) =>
                        current.includes(day)
                          ? current.filter((value) => value !== day)
                          : [...current, day],
                      )
                    }
                    className={cn(
                      "rounded-lg border py-2.5 text-[11px] font-semibold transition",
                      selected
                        ? "border-volt bg-volt text-on-volt"
                        : "border-line bg-surface-high text-muted hover:border-muted/60",
                    )}
                  >
                    {weekdayShort(day)}
                  </button>
                );
              })}
            </div>
          </div>

          <Field label="Riwayat cedera (opsional)">
            <textarea
              className={cn(inputClass, "min-h-[72px] resize-y")}
              value={injury}
              onChange={(event) => setInjury(event.target.value)}
              placeholder="Mis. nyeri lutut 2025, sudah pulih"
            />
          </Field>

          {error ? (
            <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
              {error}
            </p>
          ) : null}
        </Card>
      </section>

      <section>
        <SectionHeader
          title="Model AI"
          trailing={<Pill label={aiModelLabel(modelDraft)} tone="volt" />}
        />
        <Card className="space-y-3.5 p-4">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-volt" />
            <p className="text-xs leading-relaxed text-muted">
              Model dipakai AI Coach dan penyempurnaan rencana mode lomba.
              Semua pilihan di bawah tersedia di Gemini API free tier, tetapi
              kuota tiap model berbeda dan bisa berubah dari sisi Google.
            </p>
          </div>

          <ModelPicker value={modelDraft} onChange={setModelDraft} />

          <p className="text-[11px] leading-relaxed text-muted">
            Bila kuota habis (HTTP 429) atau model tidak tersedia, pilih model
            lain atau tunggu beberapa saat. Rencana mode lomba otomatis kembali
            memakai rule engine, sedangkan chat akan menampilkan pesan error.
          </p>
        </Card>
      </section>

      <section>
        <SectionHeader title="Koneksi Strava" />
        <Card className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-muted" />
              <div>
                <p className="text-sm font-medium text-text">
                  {connected ? "Strava terhubung" : "Belum terhubung"}
                </p>
                <p className="text-[11px] text-muted">
                  Server:{" "}
                  {health == null
                    ? "memeriksa…"
                    : health
                      ? "aktif"
                      : "tidak terjangkau"}
                </p>
              </div>
            </div>
            <Pill
              label={connected ? "aktif" : "offline"}
              tone={connected ? "ok" : "warn"}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              label="Sinkronkan sekarang"
              variant="secondary"
              icon={syncing ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
              busy={syncing}
              onClick={onSync}
              className="h-10"
            />
            {connected ? (
              <Button
                label="Putuskan"
                variant="secondary"
                icon={<LogOut className="h-4 w-4" />}
                onClick={onDisconnect}
                className="h-10"
              />
            ) : (
              <Button
                label="Hubungkan Strava"
                icon={<Link2 className="h-4 w-4" />}
                onClick={onReconnect}
                className="h-10"
              />
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-muted">
            Token Strava disimpan di server. Riwayat aktivitas dan catatan sesi
            disimpan di browser ini. Tidak ada penulisan balik ke Strava.
          </p>
        </Card>
      </section>

      <section>
        <SectionHeader
          title="Akun"
          trailing={
            <Pill
              label={viewer.userId ? "Akun" : "Tamu"}
              tone={viewer.userId ? "ok" : "warn"}
            />
          }
        />
        <Card className="space-y-4 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface-high text-sm font-bold text-volt">
              {accountInitials(viewer.name ?? profile.name) || "PH"}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-semibold text-text">
                {viewer.name ?? profile.name}
              </p>
              <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-muted">
                <Mail className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {viewer.email ?? "Belum masuk ke akun"}
                </span>
              </p>
            </div>
          </div>

          {viewer.userId ? (
            <>
              <p className="text-xs leading-relaxed text-muted">
                Data latihan akun ini disinkronkan ke Supabase dan di-cache di
                browser. Keluar tidak menghapus profil, rencana, atau riwayat
                latihanmu; kamu akan kembali ke halaman login.
              </p>
              <form action="/auth/signout" method="post">
                <Button
                  type="submit"
                  label="Keluar dari akun"
                  variant="secondary"
                  icon={<LogOut className="h-4 w-4" />}
                  className="h-10"
                />
              </form>
            </>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-muted">
                Kamu memakai mode tamu. Masuk atau daftar akun untuk menyimpan
                data di cloud dan membukanya di perangkat lain. Data tamu yang
                ada akan dipindahkan ke akun pertama yang kamu pakai.
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href="/login"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface-high px-4 text-sm font-semibold text-text transition hover:border-muted/60 hover:bg-surface-plus"
                >
                  <LogIn className="h-4 w-4" />
                  Masuk atau daftar akun
                </a>
                <form action="/auth/signout" method="post">
                  <Button
                    type="submit"
                    label="Keluar dari mode tamu"
                    variant="secondary"
                    icon={<LogOut className="h-4 w-4" />}
                    className="h-10"
                  />
                </form>
              </div>
              <p className="text-[11px] leading-relaxed text-muted">
                Keluar dari mode tamu hanya menutup sesi tamu dan kembali ke
                halaman login; data di browser ini tetap tersimpan.
              </p>
            </>
          )}

          <p className="text-[11px] leading-relaxed text-muted">
            {viewer.userId
              ? "Profil, aktivitas, rencana, dan chat tersimpan di Supabase dengan cache localStorage. Token Strava tetap di server."
              : "Profil, aktivitas, rencana, dan chat disimpan di localStorage perangkat ini. Token Strava tetap di server."}
          </p>
        </Card>
      </section>

      <section>
        <SectionHeader
          title="Sinkronisasi cloud"
          trailing={
            <Pill
              label={
                !cloudEnabled
                  ? "Nonaktif"
                  : cloudState === "error"
                    ? "Tertunda"
                    : cloudState === "saved"
                      ? "Aktif"
                      : "Memproses"
              }
              tone={
                !cloudEnabled
                  ? "warn"
                  : cloudState === "error"
                    ? "danger"
                    : cloudState === "saved"
                      ? "ok"
                      : "cyan"
              }
            />
          }
        />
        <Card className="space-y-3.5 p-4">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                cloudEnabled ? "bg-ok/10 text-ok" : "bg-warn/10 text-warn",
              )}
            >
              {cloudEnabled ? (
                <Cloud className="h-5 w-5" />
              ) : (
                <CloudOff className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-text">{cloudTitle}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {cloudDetail}
              </p>
            </div>
          </div>

          {cloudEnabled && cloudError ? (
            <div className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 px-3 py-2.5">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
              <p className="text-[11px] leading-relaxed text-danger">
                {cloudError}
              </p>
            </div>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {cloudEnabled ? (
              <Button
                label={cloudState === "saving" ? "Menyimpan…" : "Sinkronkan sekarang"}
                variant="secondary"
                icon={<RefreshCw className="h-4 w-4" />}
                onClick={onCloudSync}
                disabled={cloudState === "loading" || cloudState === "saving"}
                className="h-10"
              />
            ) : (
              <a
                href="/login"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface-high px-4 text-sm font-semibold text-text transition hover:border-muted/60 hover:bg-surface-plus"
              >
                <LogIn className="h-4 w-4" />
                Masuk atau daftar akun
              </a>
            )}
            <p className="text-[11px] text-muted">
              {cloudEnabled
                ? `Terakhir sinkron: ${formatSyncMoment(lastCloudSync)}`
                : "Aktifkan dengan masuk ke akunmu."}
            </p>
          </div>

          <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
            Setiap akun hanya bisa membaca datanya sendiri lewat Row Level
            Security Supabase. Browser menyimpan cache agar aplikasi tetap jalan
            saat offline; perubahan yang tertunda diunggah otomatis saat
            koneksi kembali.
          </p>
        </Card>
      </section>

      <section>
        <SectionHeader title="Data lokal" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-violet" />
              <p className="text-sm font-semibold text-text">Mode demo</p>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Isi 12 minggu data lari sintetis. Data aktivitas saat ini akan
              diganti.
            </p>
            <Button
              label="Pakai data demo"
              variant="secondary"
              onClick={onUseDemo}
              className="mt-3 h-9 w-full text-xs"
            />
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-cyan" />
              <p className="text-sm font-semibold text-text">Penyimpanan</p>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {viewer.userId
                ? "Data akun tersimpan di Supabase dan di-cache di browser ini. Buka di perangkat lain dengan akun yang sama."
                : "Data tersimpan di localStorage perangkat ini. Masuk atau daftar akun agar tersimpan di cloud."}
            </p>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-ok" />
              {viewer.userId
                ? "Tersinkron antar perangkat lewat akunmu."
                : "Belum ada sinkronisasi antar perangkat."}
            </div>
          </Card>
        </div>
      </section>

      <section>
        <SectionHeader title="Zona berbahaya" />
        <Card tone="danger" className="p-4">
          <div className="flex items-start gap-2.5">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-text">Hapus semua data</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Menghapus profil, aktivitas, rencana, dan riwayat chat dari
                {viewer.userId
                  ? " perangkat ini dan cloud. Tindakan tidak bisa dibatalkan."
                  : " browser ini. Tindakan tidak bisa dibatalkan."}
              </p>
              {confirmReset ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    label="Ya, hapus semua"
                    variant="danger"
                    icon={<Trash2 className="h-4 w-4" />}
                    onClick={onReset}
                    className="h-9 text-xs"
                  />
                  <Button
                    label="Batal"
                    variant="secondary"
                    onClick={() => setConfirmReset(false)}
                    className="h-9 text-xs"
                  />
                </div>
              ) : (
                <Button
                  label="Hapus semua data"
                  variant="danger"
                  icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => setConfirmReset(true)}
                  className="mt-3 h-9 text-xs"
                />
              )}
            </div>
          </div>
        </Card>
      </section>

      <section>
        <SectionHeader title="Tentang" />
        <Card className="space-y-2.5 p-4 text-xs text-muted">
          <div className="flex items-center justify-between">
            <span>Versi web</span>
            <span className="font-mono text-text">2.0.0</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Engine rencana</span>
            <span className="font-mono text-text">
              {profile.mode === "daily" ? "daily-1.0.0" : "rules-1.0.0"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Model AI</span>
            <span className="truncate font-mono text-text">{model}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Target</span>
            <span className="text-text">
              {MODE_META[profile.mode].label} · {GOALS[profile.goal].label}
              {profile.mode === "race" && profile.raceDate
                ? ` · ${formatDateLong(profile.raceDate)}`
                : ""}
            </span>
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <HeartPulse className="h-3.5 w-3.5 text-volt" />
            Rule engine menyusun struktur, AI memperhalus detail, validator
            memeriksa ulang.
          </div>
        </Card>
      </section>

      {dirty ? (
        <div className="sticky bottom-20 z-20 pt-1 lg:bottom-0">
          <Card className="flex flex-col gap-2.5 border-volt/40 bg-surface/95 p-3 shadow-[0_-8px_24px_rgba(0,0,0,0.45)] backdrop-blur">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <TriangleAlert className="h-4 w-4 shrink-0 text-warn" />
                <p className="text-xs leading-relaxed text-muted">
                  Ada perubahan yang belum disimpan.
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  label="Batalkan"
                  variant="secondary"
                  onClick={discard}
                  className="h-9 flex-1 text-xs sm:flex-none"
                />
                <Button
                  label="Simpan perubahan"
                  icon={<Save className="h-4 w-4" />}
                  onClick={save}
                  className="h-9 flex-1 text-xs sm:flex-none"
                />
              </div>
            </div>
            {error ? (
              <p className="text-xs font-medium text-danger">{error}</p>
            ) : null}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
