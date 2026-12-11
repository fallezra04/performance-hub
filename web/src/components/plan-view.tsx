"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { SessionTile } from "./session-tile";
import {
  Button,
  Card,
  cn,
  EmptyState,
  inputClass,
  Pill,
  SectionHeader,
  SelectPill,
  type Tone,
} from "./ui";
import {
  GOALS,
  MODE_META,
  PHASE_META,
  SESSION_META,
  SESSION_TYPES,
} from "@/lib/domain";
import { formatDateLong, formatDistance } from "@/lib/format";
import { aiModelLabel } from "@/lib/ai-models";
import { dailyPlanWarnings } from "@/lib/plan-edit";
import { currentWeek, findSession, planTotals, weekOf } from "@/lib/plan-utils";
import { sessionVisual } from "./session-tile";
import type {
  PlanMode,
  PlanPhase,
  SessionType,
  TrainingPlan,
  TrainingSession,
} from "@/lib/types";

const PHASE_TONE: Record<PlanPhase, Tone> = {
  base: "cyan",
  build: "volt",
  peak: "warn",
  taper: "violet",
  deload: "ok",
};

const PHASE_BAR: Record<PlanPhase, string> = {
  base: "bg-cyan/60",
  build: "bg-volt/70",
  peak: "bg-warn/70",
  taper: "bg-violet/60",
  deload: "bg-ok/60",
};

const RULES = [
  "Kenaikan volume maksimal 10% per minggu",
  "Long run maksimal 35% dari volume minggu",
  "Maksimal 2 sesi kualitas, tidak berurutan",
  "Minimal 1 hari istirahat penuh",
  "Deload tiap minggu ke-4, taper sebelum lomba",
];

const DAILY_RULES = [
  "Easy run mendominasi, kualitas maksimal 2 sesi per minggu",
  "Long run ditempatkan di hari terakhir yang tersedia",
  "Minimal 1 hari istirahat penuh setiap minggu",
  "Volume naik maksimal 5% per minggu, deload tiap minggu ke-4",
  "Setiap hari bisa diubah, lalu diterapkan ke minggu berikutnya",
];

export function PlanView({
  plan,
  mode,
  model,
  generating,
  onGenerate,
  onOpenSession,
  onEditSession,
  onExtend,
}: {
  plan: TrainingPlan | null;
  mode: PlanMode;
  model: string;
  generating: boolean;
  onGenerate: (useAi: boolean) => void;
  onOpenSession: (sessionId: string) => void;
  onEditSession: (
    sessionId: string,
    patch: { type: SessionType; distanceKm?: number | null },
    applyToFuture: boolean,
  ) => void;
  onExtend: () => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [withAi, setWithAi] = useState(true);
  const [editId, setEditId] = useState<string | null>(null);

  useEffect(() => {
    setSelected(null);
    setSheetOpen(false);
    setEditId(null);
  }, [plan?.id]);

  const current = plan ? currentWeek(plan)?.weekIndex ?? 1 : 1;
  const activeIndex = Math.min(
    Math.max(selected ?? current, 1),
    plan?.weeks.length ?? 1,
  );
  const week = plan ? weekOf(plan, activeIndex) : null;
  const totals = planTotals(plan);
  const raceInDays =
    plan?.raceDate != null
      ? Math.max(
          0,
          Math.round(
            (new Date(`${plan.raceDate}T00:00:00`).getTime() - Date.now()) /
              86_400_000,
          ),
        )
      : null;
  const isDaily = plan?.mode === "daily" || (plan == null && mode === "daily");
  const editing = plan ? findSession(plan, editId) : null;
  const notes = plan
    ? [...new Set([...plan.warnings, ...dailyPlanWarnings(plan)])]
    : [];

  const maxVolume = useMemo(
    () => (plan ? Math.max(...plan.weeks.map((item) => item.targetVolumeKm), 1) : 1),
    [plan],
  );

  function startGenerate() {
    setSheetOpen(false);
    onGenerate(isDaily ? false : withAi);
  }

  if (!plan) {
    return (
      <div className="space-y-4">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            Rencana
          </h1>
          <p className="mt-1 text-sm text-muted">
            {MODE_META[mode].description}
          </p>
        </header>

        <EmptyState
          icon={<CalendarRange className="h-6 w-6" />}
          title="Belum ada rencana"
          message={
            isDaily
              ? "Jadwal harian 8 minggu akan mengisi easy run, long run, kualitas, dan hari istirahat. Minimal satu minggu data Strava membantu menyesuaikan volume."
              : "Rencana dibangun dari 4-12 minggu data Strava. Minimal satu minggu data sudah cukup untuk mulai, atau pakai mode demo."
          }
          action={
            <Button
              label="Buat rencana"
              icon={<Sparkles className="h-4 w-4" />}
              busy={generating}
              onClick={() => setSheetOpen(true)}
            />
          }
        />

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-volt" />
            <h2 className="text-sm font-semibold text-text">Aturan yang selalu dijaga</h2>
          </div>
          <ul className="mt-3 space-y-2">
            {(isDaily ? DAILY_RULES : RULES).map((rule) => (
              <li key={rule} className="flex gap-2 text-sm leading-relaxed text-muted">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-volt" />
                {rule}
              </li>
            ))}
          </ul>
        </Card>

        <GenerateSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          withAi={withAi}
          setWithAi={setWithAi}
          onConfirm={startGenerate}
          busy={generating}
          hasPlan={false}
          daily={isDaily}
          model={model}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {MODE_META[plan.mode].label} · {GOALS[plan.goal].label}
            {plan.mode === "race" && plan.raceDate
              ? ` · ${formatDateLong(plan.raceDate)}`
              : ""}
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            {plan.mode === "daily"
              ? `Jadwal ${plan.weeks.length} minggu`
              : `${raceInDays ?? 0} hari menuju lomba`}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            {plan.summary}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {plan.mode === "daily" ? (
            <Button
              label="Perpanjang 4 minggu"
              variant="secondary"
              icon={<Plus className="h-4 w-4" />}
              onClick={onExtend}
              className="h-10"
            />
          ) : null}
          <Button
            label={generating ? "Menyusun" : "Buat ulang"}
            variant="secondary"
            icon={generating ? <RotateCcw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            onClick={() => setSheetOpen(true)}
            disabled={generating}
            className="h-10"
          />
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Total" value={formatDistance(totals.totalDistanceKm)} />
        <Stat label="Sesi" value={String(totals.sessionCount)} />
        <Stat label="Selesai" value={String(totals.completedCount)} />
        <Stat label="Engine" value={plan.engineVersion} />
      </div>

      {plan.mode !== mode ? (
        <Card tone="warn" className="flex items-start gap-2.5 p-4">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <div>
            <p className="text-sm font-semibold text-text">
              Mode profil sudah berubah
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Profil sekarang memakai mode {MODE_META[mode].label}, sedangkan
              rencana ini masih mode {MODE_META[plan.mode].label}. Buat ulang
              rencana agar jadwal mengikuti mode terbaru.
            </p>
          </div>
        </Card>
      ) : null}

      <Card className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            Peta fase
          </span>
          <Pill
            label={plan.isFallback ? "Rule engine" : plan.modelUsed ?? "AI"}
            tone={plan.isFallback ? "muted" : "volt"}
          />
        </div>

        <div className="mt-3 flex h-16 items-end gap-1">
          {plan.weeks.map((item) => {
            const height = Math.max(18, Math.round((item.targetVolumeKm / maxVolume) * 100));
            const isActive = item.weekIndex === activeIndex;
            return (
              <button
                key={item.weekIndex}
                type="button"
                onClick={() => setSelected(item.weekIndex)}
                title={`Minggu ${item.weekIndex} · ${PHASE_META[item.phase].label} · ${formatDistance(item.targetVolumeKm)}`}
                className={cn(
                  "group relative flex-1 rounded-t-sm transition-all",
                  PHASE_BAR[item.phase],
                  isActive ? "ring-2 ring-volt ring-offset-1 ring-offset-surface" : "opacity-70 hover:opacity-100",
                )}
                style={{ height: `${height}%` }}
              >
                <span className="sr-only">
                  Minggu {item.weekIndex}, {PHASE_META[item.phase].label}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
          <span>Minggu 1</span>
          <span>Minggu {plan.weeks.length}</span>
        </div>

        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">
          {(Object.keys(PHASE_META) as PlanPhase[])
            .filter((phase) => plan.weeks.some((item) => item.phase === phase))
            .map((phase) => (
            <span key={phase} className="inline-flex items-center gap-1.5 text-[10px] text-muted">
              <span className={cn("h-1.5 w-1.5 rounded-full", PHASE_BAR[phase])} />
              {PHASE_META[phase].label}
            </span>
          ))}
        </div>
      </Card>

      {week ? (
        <>
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Minggu sebelumnya"
                onClick={() => setSelected(Math.max(1, activeIndex - 1))}
                disabled={activeIndex <= 1}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-text transition hover:bg-surface-high disabled:text-muted/40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0 flex-1 text-center">
                <p className="text-sm font-semibold text-text">
                  Minggu {week.weekIndex} dari {plan.weeks.length}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {PHASE_META[week.phase].label} · target {formatDistance(week.targetVolumeKm)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Minggu berikutnya"
                onClick={() => setSelected(Math.min(plan.weeks.length, activeIndex + 1))}
                disabled={activeIndex >= plan.weeks.length}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-text transition hover:bg-surface-high disabled:text-muted/40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Pill label={PHASE_META[week.phase].label} tone={PHASE_TONE[week.phase]} />
              <Pill
                label={`${
                  week.sessions.filter(
                    (session) =>
                      SESSION_META[session.type].quality,
                  ).length
                } sesi kualitas`}
              />
              <Pill label={`rencana ${formatDistance(week.targetVolumeKm)}`} />
              {week.weekIndex === current ? <Pill label="minggu ini" tone="volt" /> : null}
            </div>

            {week.focus ? (
              <p className="mt-3 text-center text-xs text-muted">{week.focus}</p>
            ) : null}
          </Card>

          <section>
            <SectionHeader
              title={plan.mode === "daily" ? "Jadwal minggu ini" : "Sesi minggu ini"}
              trailing={
                plan.mode === "daily" ? (
                  <span className="text-[11px] text-muted">7 hari · bisa diubah</span>
                ) : null
              }
            />
            <div className="space-y-2">
              {week.sessions.map((session) => (
                <div key={session.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <SessionTile
                      session={session}
                      showDate
                      onClick={() => onOpenSession(session.id)}
                    />
                  </div>
                  {plan.mode === "daily" ? (
                    <button
                      type="button"
                      aria-label={`Ubah ${session.title}`}
                      onClick={() => setEditId(session.id)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-muted transition hover:border-muted/60 hover:text-text"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
            {plan.mode === "daily" ? (
              <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
                Ketuk ikon pensil untuk mengganti jenis sesi, jarak, atau
                menjadikan hari itu istirahat. Perubahan bisa diterapkan ke
                minggu-minggu berikutnya.
              </p>
            ) : null}
          </section>
        </>
      ) : null}

      {notes.length > 0 ? (
        <Card tone="warn" className="p-4">
          <div className="flex items-center gap-2">
            <TriangleAlert className="h-4 w-4 text-warn" />
            <h2 className="text-sm font-semibold text-text">Catatan</h2>
          </div>
          <ul className="mt-2.5 space-y-2">
            {notes.map((warning) => (
              <li key={warning} className="flex gap-2 text-xs leading-relaxed text-muted">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-warn" />
                {warning}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <GenerateSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        withAi={withAi}
        setWithAi={setWithAi}
        onConfirm={startGenerate}
        busy={generating}
        hasPlan
        daily={plan.mode === "daily"}
        model={model}
      />

      {editing ? (
        <ScheduleSheet
          session={editing}
          onClose={() => setEditId(null)}
          onSave={(type, distanceKm, applyToFuture) => {
            onEditSession(editing.id, { type, distanceKm }, applyToFuture);
            setEditId(null);
          }}
        />
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="px-3 py-2.5">
      <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
        {label}
      </p>
      <p className="mt-1 truncate font-mono text-xs text-text">{value}</p>
    </Card>
  );
}

function GenerateSheet({
  open,
  onClose,
  withAi,
  setWithAi,
  onConfirm,
  busy,
  hasPlan,
  daily,
  model,
}: {
  open: boolean;
  onClose: () => void;
  withAi: boolean;
  setWithAi: (value: boolean) => void;
  onConfirm: () => void;
  busy: boolean;
  hasPlan: boolean;
  daily: boolean;
  model: string;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        className="w-full max-w-md rounded-t-2xl border border-line bg-surface p-5 shadow-2xl sm:rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={hasPlan ? "Buat ulang rencana" : "Buat rencana latihan"}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-text">
              {hasPlan ? "Buat ulang rencana" : "Buat rencana latihan"}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {daily
                ? "Mesin aturan menyusun jadwal harian: easy run, long run, kualitas, dan hari istirahat. Setelah dibuat, setiap hari bisa Anda ubah."
                : "Mesin aturan menyusun kerangka (volume, fase, hari istirahat). Gemini hanya memperhalus detail sesi, lalu hasilnya divalidasi ulang."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-surface-high hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-2">
          {daily ? (
            <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-high/60 px-3 py-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-volt" />
              <p className="text-xs leading-relaxed text-muted">
                Jadwal harian memakai mesin aturan agar pola mingguan tetap
                konsisten dan aman. AI coach tetap tersedia di tab Coach.
              </p>
            </div>
          ) : (
            <>
              <SelectPill
                label={`Dengan AI · ${aiModelLabel(model)}`}
                icon={<Sparkles className="h-4 w-4" />}
                selected={withAi}
                onClick={() => setWithAi(true)}
                className="w-full justify-start"
              />
              <SelectPill
                label="Rule engine saja"
                icon={<ShieldCheck className="h-4 w-4" />}
                selected={!withAi}
                onClick={() => setWithAi(false)}
                className="w-full justify-start"
              />
              <p className="px-1 text-[11px] leading-relaxed text-muted">
                Model bisa diganti di tab Coach atau Pengaturan. Hasil AI tetap
                divalidasi mesin aturan sebelum disimpan.
              </p>
            </>
          )}
        </div>

        <div className="mt-5 flex gap-2.5">
          <Button label="Batal" variant="secondary" onClick={onClose} className="flex-1" />
          <Button
            label={hasPlan ? "Buat ulang" : "Buat rencana"}
            icon={<Play className="h-4 w-4" />}
            busy={busy}
            onClick={onConfirm}
            className="flex-[2]"
          />
        </div>
      </div>
    </div>
  );
}

function ScheduleSheet({
  session,
  onClose,
  onSave,
}: {
  session: TrainingSession;
  onClose: () => void;
  onSave: (
    type: SessionType,
    distanceKm: number | null,
    applyToFuture: boolean,
  ) => void;
}) {
  const [type, setType] = useState<SessionType>(session.type);
  const [distance, setDistance] = useState(
    session.distanceKm != null ? String(session.distanceKm) : "",
  );
  const [applyToFuture, setApplyToFuture] = useState(false);

  useEffect(() => {
    setType(session.type);
    setDistance(session.distanceKm != null ? String(session.distanceKm) : "");
    setApplyToFuture(false);
  }, [session.id, session.type, session.distanceKm]);

  const isRun = SESSION_META[type].run;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 shadow-2xl sm:rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Ubah sesi harian"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-text">Ubah sesi</h2>
            <p className="mt-1 text-xs text-muted">{formatDateLong(session.date)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-surface-high hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
            Jenis sesi
          </p>
          <div className="grid grid-cols-2 gap-2">
            {SESSION_TYPES.map((value) => {
              const visual = sessionVisual(value);
              const Icon = visual.icon;
              return (
                <SelectPill
                  key={value}
                  label={SESSION_META[value].label}
                  icon={<Icon className="h-4 w-4" />}
                  selected={type === value}
                  onClick={() => setType(value)}
                  className="justify-start"
                />
              );
            })}
          </div>
        </div>

        {isRun ? (
          <div className="mt-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              Jarak (km)
            </p>
            <input
              className={inputClass}
              value={distance}
              inputMode="decimal"
              placeholder="Kosongkan untuk jarak otomatis"
              onChange={(event) => setDistance(event.target.value)}
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Pace dan deskripsi dihitung ulang otomatis mengikuti jenis sesi.
            </p>
          </div>
        ) : null}

        <button
          type="button"
          aria-pressed={applyToFuture}
          onClick={() => setApplyToFuture((value) => !value)}
          className={cn(
            "mt-4 flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left transition",
            applyToFuture
              ? "border-volt bg-volt/10"
              : "border-line bg-surface-high hover:border-muted/60",
          )}
        >
          <span
            className={cn(
              "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
              applyToFuture ? "border-volt bg-volt text-on-volt" : "border-muted/50",
            )}
          >
            {applyToFuture ? <CheckIcon /> : null}
          </span>
          <span>
            <span className="block text-xs font-semibold text-text">
              Terapkan ke minggu berikutnya
            </span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
              Pola minggu ini dipakai ulang. Minggu yang sudah punya sesi selesai
              atau dilewati tidak diubah.
            </span>
          </span>
        </button>

        <div className="mt-5 flex gap-2.5">
          <Button label="Batal" variant="secondary" onClick={onClose} className="flex-1" />
          <Button
            label="Simpan sesi"
            icon={<Play className="h-4 w-4" />}
            onClick={() => {
              const parsed = Number.parseFloat(distance.replace(",", "."));
              const distanceKm =
                isRun && Number.isFinite(parsed) && parsed > 0 ? parsed : null;
              onSave(type, distanceKm, applyToFuture);
            }}
            className="flex-[2]"
          />
        </div>
      </div>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" aria-hidden="true">
      <path
        d="M2 6.2 4.6 8.8 10 3.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
