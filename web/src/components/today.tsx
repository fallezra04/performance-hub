"use client";

import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  Footprints,
  HeartPulse,
  RefreshCw,
  TriangleAlert,
  TrendingUp,
} from "lucide-react";
import { AcwrBar, LoadChart } from "./charts";
import { SessionTile, sessionVisual } from "./session-tile";
import {
  Button,
  Card,
  cn,
  EmptyState,
  MetricCard,
  Pill,
  SectionHeader,
  Spinner,
  toneClasses,
  type Tone,
} from "./ui";
import { GOALS, MODE_META, SESSION_META } from "@/lib/domain";
import {
  formatDateLong,
  formatDateShort,
  formatDistance,
  formatPacePerKm,
  isoDate,
  roundTo,
  weekdayShort,
} from "@/lib/format";
import { isRunActivity } from "@/lib/engines/load";
import {
  calendarSessionOn,
  currentWeek,
  planTotals,
  upcomingSessions,
  weekSessions,
} from "@/lib/plan-utils";
import type {
  Activity,
  AthleteProfile,
  DailyMetric,
  SessionType,
  TrainingPlan,
} from "@/lib/types";

const SHORT_TYPE: Record<SessionType, string> = {
  easy: "Easy",
  long: "Long",
  tempo: "Tempo",
  interval: "Inter",
  recovery: "Rec",
  rest: "Rest",
  cross: "Cross",
};

interface Readiness {
  label: string;
  tone: Tone;
  advice: string;
}

function readinessFor(acwr: number): Readiness {
  if (acwr <= 0) {
    return {
      label: "Belum ada data",
      tone: "muted",
      advice:
        "Butuh minimal 28 hari data beban untuk menghitung rasio akut-kronis yang bermakna.",
    };
  }
  if (acwr < 0.8) {
    return {
      label: "Di bawah optimal",
      tone: "cyan",
      advice:
        "Beban 7 hari terakhir lebih rendah dari kebiasaan. Aman menaikkan volume bertahap.",
    };
  }
  if (acwr <= 1.3) {
    return {
      label: "Optimal",
      tone: "ok",
      advice: "Beban naik dalam rentang aman 0.8-1.3. Ikuti sesi sesuai rencana.",
    };
  }
  if (acwr <= 1.5) {
    return {
      label: "Mulai tinggi",
      tone: "warn",
      advice:
        "Beban naik cukup cepat. Kurangi intensitas bila tidur kurang atau badan terasa berat.",
    };
  }
  return {
    label: "Risiko tinggi",
    tone: "danger",
    advice:
      "Beban 7 hari jauh di atas kebiasaan. Ganti sesi berat dengan recovery dan evaluasi jadwal.",
  };
}

function lastSevenDaysKm(activities: Activity[]): number {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
  let total = 0;
  for (const activity of activities) {
    if (!isRunActivity(activity)) continue;
    const day = new Date(activity.startDate);
    if (day >= start && day <= today) total += activity.distanceM / 1000;
  }
  return roundTo(total, 1);
}

export function TodayView({
  profile,
  plan,
  metrics,
  activities,
  syncing,
  onSync,
  onOpenSession,
  onOpenPlan,
}: {
  profile: AthleteProfile;
  plan: TrainingPlan | null;
  metrics: DailyMetric[];
  activities: Activity[];
  syncing: boolean;
  onSync: () => void;
  onOpenSession: (sessionId: string) => void;
  onOpenPlan: () => void;
}) {
  const today = new Date();
  const latest = metrics.length > 0 ? metrics[metrics.length - 1] : null;
  const readiness = readinessFor(latest?.acwr ?? 0);
  const todayKey = isoDate(today);
  const todaySession = calendarSessionOn(plan, today);
  const upcoming = upcomingSessions(plan, 4);
  const totals = planTotals(plan);
  const week = plan ? currentWeek(plan) : null;
  const schedule = plan?.mode === "daily" ? weekSessions(plan) : [];
  const runs = activities.filter((activity) => isRunActivity(activity));
  const sevenDayKm = lastSevenDaysKm(activities);
  const recent = runs.slice(0, 3);
  const raceInDays =
    plan?.raceDate != null
      ? Math.max(
          0,
          Math.round(
            (new Date(`${plan.raceDate}T00:00:00`).getTime() - today.getTime()) /
              86_400_000,
          ),
        )
      : null;
  const weekCompleted = week
    ? week.sessions.filter(
        (session) => session.type !== "rest" && session.status === "completed",
      ).length
    : 0;
  const weekRuns = week
    ? week.sessions.filter((session) => session.type !== "rest").length
    : 0;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {formatDateLong(today)}
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            Halo, {profile.name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {todaySession
              ? todaySession.type === "rest"
                ? "Hari ini istirahat. Tidur cukup dan mobilitas ringan."
                : `Hari ini: ${todaySession.title}`
              : "Tidak ada sesi wajib hari ini. Jaga pemulihan."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            label={syncing ? "Menyinkronkan" : "Sinkronkan"}
            variant="secondary"
            icon={
              syncing ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />
            }
            busy={syncing}
            onClick={onSync}
            className="h-10"
          />
          <Button
            label="Rencana"
            icon={<CalendarDays className="h-4 w-4" />}
            onClick={onOpenPlan}
            className="h-10"
          />
        </div>
      </header>

      {latest == null ? (
        <EmptyState
          icon={<HeartPulse className="h-6 w-6" />}
          title="Belum ada data latihan"
          message="Tarik aktivitas Strava untuk menghitung beban, ACWR, dan kesiapan hari ini. Atau pakai data demo dari Pengaturan."
          action={
            <Button
              label="Sinkronkan sekarang"
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={onSync}
              busy={syncing}
            />
          }
        />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card
            tone={readiness.tone}
            className="relative overflow-hidden p-5"
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-60"
              style={{
                background:
                  "radial-gradient(420px 200px at 100% 0%, rgba(200,255,61,0.08), transparent 70%)",
              }}
            />
            <div className="relative flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                Kesiapan hari ini
              </span>
              <Pill label={readiness.label} tone={readiness.tone} />
            </div>
            <div className="relative mt-3 flex items-end gap-2">
              <span
                className={cn(
                  "tabular text-5xl font-semibold leading-none",
                  toneClasses[readiness.tone].text,
                )}
              >
                {latest == null || latest.acwr <= 0 ? "—" : latest.acwr.toFixed(2)}
              </span>
              <span className="pb-1 text-xs text-muted">ACWR</span>
              <span className="ml-auto pb-1 text-right text-[11px] leading-snug text-muted">
                Akut 7 hari vs kronis 28 hari
              </span>
            </div>
            <div className="relative mt-5">
              <AcwrBar value={latest?.acwr ?? 0} />
            </div>
            <p className="relative mt-3 text-sm leading-relaxed text-muted">
              {readiness.advice}
            </p>
          </Card>

          <section>
            <SectionHeader
              title="Hari ini"
              trailing={
                plan ? (
                  <span className="text-[11px] text-muted">
                    Minggu {week?.weekIndex ?? 1} · {week?.phase ?? "base"}
                  </span>
                ) : null
              }
            />
            {todaySession ? (
              <SessionTile
                session={todaySession}
                onClick={() => onOpenSession(todaySession.id)}
              />
            ) : (
              <Card className="flex items-center gap-3 px-4 py-3.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-high">
                  <CircleCheck className="h-[18px] w-[18px] text-muted" />
                </span>
                <div>
                  <p className="text-sm font-medium text-text">
                    Tidak ada sesi hari ini
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {plan == null
                      ? "Rencana belum dibuat. Buka tab Rencana untuk memulai."
                      : "Manfaatkan untuk pemulihan: tidur cukup dan mobilitas ringan."}
                  </p>
                </div>
              </Card>
            )}
          </section>

          {schedule.length > 0 ? (
            <section>
              <SectionHeader
                title="Jadwal minggu ini"
                trailing={
                  <button
                    type="button"
                    onClick={onOpenPlan}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-volt hover:underline"
                  >
                    Ubah jadwal <ChevronRight className="h-3 w-3" />
                  </button>
                }
              />
              <div className="grid grid-cols-7 gap-1.5">
                {schedule.map((session) => {
                  const visual = sessionVisual(session.type);
                  const Icon = visual.icon;
                  const isToday = session.date === todayKey;
                  return (
                    <button
                      key={session.id}
                      type="button"
                      onClick={() => onOpenSession(session.id)}
                      title={`${SESSION_META[session.type].label} · ${formatDateShort(session.date)}`}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 transition",
                        isToday
                          ? "border-volt bg-volt/10"
                          : "border-line bg-surface hover:border-muted/50",
                      )}
                    >
                      <span
                        className={cn(
                          "text-[9px] font-semibold uppercase tracking-[0.06em]",
                          isToday ? "text-volt" : "text-muted",
                        )}
                      >
                        {weekdayShort(session.dayOfWeek)}
                      </span>
                      <span
                        className={cn(
                          "flex h-7 w-7 items-center justify-center rounded-lg",
                          toneClasses[visual.tone].bg,
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-3.5 w-3.5",
                            session.type === "rest"
                              ? "text-muted"
                              : toneClasses[visual.tone].text,
                          )}
                        />
                      </span>
                      <span
                        className={cn(
                          "w-full truncate text-center text-[9px] font-medium",
                          session.type === "rest" ? "text-muted" : "text-text",
                        )}
                      >
                        {SHORT_TYPE[session.type]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section>
            <SectionHeader
              title="Fitness vs fatigue"
              trailing={<span className="text-[11px] text-muted">42 hari</span>}
            />
            <Card className="p-4">
              <LoadChart metrics={metrics} />
            </Card>
          </section>

          {upcoming.length > 0 ? (
            <section>
              <SectionHeader
                title="Sesi berikutnya"
                trailing={
                  <button
                    type="button"
                    onClick={onOpenPlan}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-volt hover:underline"
                  >
                    Lihat rencana <ChevronRight className="h-3 w-3" />
                  </button>
                }
              />
              <div className="space-y-2">
                {upcoming.map((session) => (
                  <SessionTile
                    key={session.id}
                    session={session}
                    showDate
                    onClick={() => onOpenSession(session.id)}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <MetricCard
              label="Fitness (CTL)"
              value={latest ? latest.ctl.toFixed(0) : "—"}
              unit="load"
              footnote="Rata-rata 42 hari"
              tone="cyan"
            />
            <MetricCard
              label="Fatigue (ATL)"
              value={latest ? latest.atl.toFixed(0) : "—"}
              unit="load"
              footnote="Beban 7 hari"
              tone="violet"
            />
            <MetricCard
              label="ACWR"
              value={latest && latest.acwr > 0 ? latest.acwr.toFixed(2) : "—"}
              footnote={readiness.label.toLowerCase()}
              tone={readiness.tone}
            />
            <MetricCard
              label="7 hari terakhir"
              value={sevenDayKm.toFixed(1)}
              unit="km"
              footnote={`${runs.length} lari tersimpan`}
              tone="volt"
            />
          </div>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Progres rencana
              </span>
              {plan ? (
                <Pill
                  label={plan.isFallback ? "Rule engine" : "AI"}
                  tone={plan.isFallback ? "muted" : "volt"}
                />
              ) : null}
            </div>

            {plan ? (
              <>
                {plan.mode === "daily" ? (
                  <>
                    <p className="mt-2 text-2xl font-semibold leading-none text-text tabular">
                      {week ? `Minggu ${week.weekIndex}` : "—"}
                      <span className="ml-1 text-xs font-normal text-muted">
                        dari {plan.weeks.length}
                      </span>
                    </p>
                    <p className="mt-1.5 text-[11px] text-muted">
                      {weekCompleted}/{weekRuns} sesi minggu ini selesai ·{" "}
                      {MODE_META.daily.label}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-2xl font-semibold leading-none text-text tabular">
                    {raceInDays ?? 0}
                    <span className="ml-1 text-xs font-normal text-muted">
                      hari menuju lomba
                    </span>
                  </p>
                )}
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-high">
                  <div
                    className="h-full rounded-full bg-volt transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        totals.sessionCount === 0
                          ? 0
                          : (totals.completedCount / totals.sessionCount) * 100,
                      )}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-muted">
                  {totals.completedCount}/{totals.sessionCount} sesi selesai ·{" "}
                  {formatDistance(totals.totalDistanceKm)} total
                </p>
                <Button
                  label="Buka rencana"
                  variant="secondary"
                  icon={<ArrowRight className="h-4 w-4" />}
                  onClick={onOpenPlan}
                  className="mt-3 h-9 w-full text-xs"
                />
              </>
            ) : (
              <>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Belum ada rencana. Mesin aturan akan menyusun periodisasi dari
                  riwayat latihan Anda.
                </p>
                <Button
                  label="Buat rencana"
                  icon={<TrendingUp className="h-4 w-4" />}
                  onClick={onOpenPlan}
                  className="mt-3 h-9 w-full text-xs"
                />
              </>
            )}
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                Aktivitas terbaru
              </span>
              <Footprints className="h-3.5 w-3.5 text-muted" />
            </div>
            {recent.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Belum ada aktivitas. Sinkronkan Strava atau pakai data demo.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {recent.map((activity) => {
                  const visual = sessionVisual("easy");
                  const Icon = visual.icon;
                  return (
                    <li key={activity.stravaId} className="flex items-center gap-2.5 py-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-cyan/10">
                        <Icon className="h-3.5 w-3.5 text-cyan" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-text">
                          {formatDistance(activity.distanceM / 1000)}
                        </p>
                        <p className="text-[10px] text-muted">
                          {formatDateShort(activity.startDate)} ·{" "}
                          {formatPacePerKm(activity.paceSecPerKm)}
                        </p>
                      </div>
                      <span className="tabular text-[10px] text-muted">
                        {Math.round(activity.trimp)} TRIMP
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {profile.injuryNotes ? (
            <Card tone="warn" className="flex gap-2.5 p-3.5">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-warn">
                  Catatan cedera
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {profile.injuryNotes}
                </p>
              </div>
            </Card>
          ) : null}

          <Card className="p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              Target
            </p>
            <p className="mt-1 text-sm font-medium text-text">
              {MODE_META[profile.mode].label} · {GOALS[profile.goal].label}
              {profile.mode === "race" && profile.raceDate
                ? ` · ${formatDateLong(profile.raceDate)}`
                : ""}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              {profile.daysAvailable.length} hari latihan per minggu
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
