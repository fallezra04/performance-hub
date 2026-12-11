import { isoDate, roundTo } from "./format";
import type { PlanWeek, SessionStatus, TrainingPlan, TrainingSession } from "./types";

export function allSessions(plan: TrainingPlan): TrainingSession[] {
  return plan.weeks.flatMap((week) => week.sessions);
}

export function findSession(
  plan: TrainingPlan | null,
  sessionId: string | null,
): TrainingSession | null {
  if (!plan || !sessionId) return null;
  return allSessions(plan).find((session) => session.id === sessionId) ?? null;
}

export function sessionOn(plan: TrainingPlan | null, date: Date): TrainingSession | null {
  if (!plan) return null;
  const key = isoDate(date);
  return (
    allSessions(plan).find(
      (session) => session.date === key && session.type !== "rest",
    ) ?? null
  );
}

export function calendarSessionOn(
  plan: TrainingPlan | null,
  date: Date,
): TrainingSession | null {
  if (!plan) return null;
  const key = isoDate(date);
  return allSessions(plan).find((session) => session.date === key) ?? null;
}

export function weekSessions(plan: TrainingPlan | null): TrainingSession[] {
  if (!plan) return [];
  const week = currentWeek(plan);
  if (!week) return [];
  return [...week.sessions].sort((a, b) => a.date.localeCompare(b.date));
}

export function currentWeek(plan: TrainingPlan): PlanWeek | null {
  const today = isoDate(new Date());
  return (
    plan.weeks.find((week) => week.sessions.some((session) => session.date === today)) ??
    plan.weeks.find((week) => week.sessions.some((session) => session.date > today)) ??
    plan.weeks[plan.weeks.length - 1] ??
    null
  );
}

export function upcomingSessions(plan: TrainingPlan | null, limit = 4): TrainingSession[] {
  if (!plan) return [];
  const today = isoDate(new Date());
  return allSessions(plan)
    .filter((session) => session.date > today && session.type !== "rest")
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

export function weekOf(plan: TrainingPlan, weekIndex: number): PlanWeek {
  return plan.weeks.find((week) => week.weekIndex === weekIndex) ?? plan.weeks[0];
}

export function markSession(
  plan: TrainingPlan,
  sessionId: string,
  patch: {
    status: SessionStatus;
    rpe?: number | null;
    pain?: number | null;
    notes?: string | null;
  },
): TrainingPlan {
  return {
    ...plan,
    weeks: plan.weeks.map((week) => ({
      ...week,
      sessions: week.sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              status: patch.status,
              rpe: patch.rpe ?? session.rpe ?? null,
              pain: patch.pain ?? session.pain ?? null,
              notes: patch.notes ?? null,
            }
          : session,
      ),
    })),
  };
}

export function planTotals(plan: TrainingPlan | null): {
  totalDistanceKm: number;
  sessionCount: number;
  completedCount: number;
  skippedCount: number;
  qualityCount: number;
} {
  if (!plan) {
    return {
      totalDistanceKm: 0,
      sessionCount: 0,
      completedCount: 0,
      skippedCount: 0,
      qualityCount: 0,
    };
  }
  const sessions = allSessions(plan);
  return {
    totalDistanceKm: roundTo(
      sessions.reduce((sum, session) => sum + (session.distanceKm ?? 0), 0),
      1,
    ),
    sessionCount: sessions.filter((session) => session.type !== "rest").length,
    completedCount: sessions.filter((session) => session.status === "completed").length,
    skippedCount: sessions.filter((session) => session.status === "skipped").length,
    qualityCount: sessions.filter(
      (session) => session.type === "tempo" || session.type === "interval",
    ).length,
  };
}

export function completedShare(plan: TrainingPlan | null): number {
  const totals = planTotals(plan);
  if (totals.sessionCount === 0) return 0;
  return Math.round((totals.completedCount / totals.sessionCount) * 100);
}
