import { SESSION_META } from "./domain";
import { allocateDistances } from "./engines/daily";
import { defaultGoalPace } from "./engines/pace";
import { sessionSpecFor } from "./engines/session-spec";
import { roundTo } from "./format";
import type {
  PlanPhase,
  SessionType,
  TrainingPlan,
  TrainingSession,
} from "./types";

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

function defaultDistance(type: SessionType, volume: number): number {
  switch (type) {
    case "long":
      return roundTo(Math.max(6, Math.min(volume * 0.3, 34)), 1);
    case "tempo":
    case "interval":
      return roundTo(Math.max(4, volume * 0.14), 1);
    case "easy":
      return roundTo(Math.max(4, volume * 0.16), 1);
    case "recovery":
      return roundTo(Math.max(3, volume * 0.12), 1);
    default:
      return 0;
  }
}

function goalPaceOf(plan: TrainingPlan): number {
  return plan.goalPaceSecPerKm ?? defaultGoalPace(plan.goal);
}

function volumeOf(sessions: TrainingSession[]): number {
  return roundTo(
    sessions.reduce((sum, session) => sum + (session.distanceKm ?? 0), 0),
    1,
  );
}

function specForSession(
  session: TrainingSession,
  type: SessionType,
  distanceKm: number | null,
  phase: PlanPhase,
  goalPace: number,
): TrainingSession {
  const spec = sessionSpecFor({
    type,
    day: session.dayOfWeek,
    km: distanceKm ?? 0,
    phase,
    goalPace,
  });
  return {
    ...session,
    ...spec,
    distanceKm: spec.distanceKm ?? null,
    durationMin: spec.durationMin ?? null,
    targetPaceSecPerKm: spec.targetPaceSecPerKm ?? null,
    targetZone: spec.targetZone ?? null,
    status: session.status,
    rpe: session.rpe ?? null,
    pain: session.pain ?? null,
    notes: session.notes ?? null,
  };
}

export function weekPattern(
  plan: TrainingPlan,
  weekIndex: number,
): Record<number, SessionType> {
  const week = plan.weeks.find((item) => item.weekIndex === weekIndex);
  const pattern: Record<number, SessionType> = {};
  for (let day = 1; day <= 7; day += 1) {
    pattern[day] = week?.sessions.find((session) => session.dayOfWeek === day)?.type ?? "rest";
  }
  return pattern;
}

export function editSession(
  plan: TrainingPlan,
  sessionId: string,
  patch: { type: SessionType; distanceKm?: number | null },
  options: { applyToFuture?: boolean } = {},
): TrainingPlan {
  const weekIndex = plan.weeks.findIndex((week) =>
    week.sessions.some((session) => session.id === sessionId),
  );
  if (weekIndex < 0) return plan;

  const week = plan.weeks[weekIndex];
  const current = week.sessions.find((session) => session.id === sessionId);
  if (!current) return plan;

  const type = patch.type;
  const isDistanceType = SESSION_META[type].run;

  let distanceKm: number | null = null;
  if (isDistanceType) {
    const defaultKm = defaultDistance(type, week.targetVolumeKm);
    const raw =
      patch.distanceKm === undefined
        ? current.distanceKm ?? defaultKm
        : patch.distanceKm ?? defaultKm;
    distanceKm = roundTo(clamp(raw, 1, 60), 1);
  }

  const sessions = week.sessions.map((session) =>
    session.id === sessionId
      ? specForSession(session, type, distanceKm, week.phase, goalPaceOf(plan))
      : session,
  );

  const updatedWeek = {
    ...week,
    sessions,
    targetVolumeKm: volumeOf(sessions),
  };

  const next: TrainingPlan = {
    ...plan,
    weeks: plan.weeks.map((item, index) =>
      index === weekIndex ? updatedWeek : item,
    ),
  };

  if (!options.applyToFuture) return next;

  const pattern = weekPattern(next, week.weekIndex);
  return applyPatternToFuture(next, week.weekIndex, pattern);
}

export function applyPatternToFuture(
  plan: TrainingPlan,
  sourceWeekIndex: number,
  pattern: Record<number, SessionType>,
): TrainingPlan {
  const goalPace = goalPaceOf(plan);

  const weeks = plan.weeks.map((week) => {
    if (week.weekIndex <= sourceWeekIndex) return week;
    if (week.sessions.some((session) => session.status !== "pending")) return week;

    const types = new Map<number, SessionType>();
    for (let day = 1; day <= 7; day += 1) {
      let type = pattern[day] ?? "rest";
      if (
        week.phase === "deload" &&
        (type === "tempo" || type === "interval")
      ) {
        type = "recovery";
      }
      types.set(day, type);
    }

    const distances = allocateDistances(week.targetVolumeKm, types);
    const sessions = week.sessions.map((session) => {
      const type = types.get(session.dayOfWeek) ?? "rest";
      return specForSession(
        session,
        type,
        distances.get(session.dayOfWeek) ?? null,
        week.phase,
        goalPace,
      );
    });

    return {
      ...week,
      sessions,
      targetVolumeKm: volumeOf(sessions),
    };
  });

  return { ...plan, weeks };
}

export function dailyPlanWarnings(plan: TrainingPlan): string[] {
  if (plan.mode !== "daily") return [];
  const warnings: string[] = [];

  for (const week of plan.weeks) {
    const runs = week.sessions.filter((session) => SESSION_META[session.type].run);
    if (runs.length === 0) continue;

    if (!week.sessions.some((session) => session.type === "rest")) {
      warnings.push(`Minggu ${week.weekIndex}: belum ada hari istirahat penuh.`);
    }

    const longs = runs.filter((session) => session.type === "long");
    if (longs.length === 0) {
      warnings.push(`Minggu ${week.weekIndex}: belum ada long run.`);
    } else if (longs.length > 1) {
      warnings.push(
        `Minggu ${week.weekIndex}: ada ${longs.length} long run. Idealnya satu per minggu.`,
      );
    } else if (week.targetVolumeKm > 0) {
      const longKm = longs[0].distanceKm ?? 0;
      if (longKm > week.targetVolumeKm * 0.35 + 0.5) {
        warnings.push(
          `Minggu ${week.weekIndex}: long run ${longKm.toFixed(1)} km melebihi 35% dari ${week.targetVolumeKm.toFixed(1)} km.`,
        );
      }
    }

    const quality = runs.filter(
      (session) => session.type === "tempo" || session.type === "interval",
    );
    if (quality.length > 2) {
      warnings.push(
        `Minggu ${week.weekIndex}: ${quality.length} sesi kualitas, idealnya maksimal 2.`,
      );
    }
    const qualityDays = quality
      .map((session) => session.dayOfWeek)
      .sort((a, b) => a - b);
    for (let index = 1; index < qualityDays.length; index += 1) {
      if (qualityDays[index] - qualityDays[index - 1] <= 1) {
        warnings.push(
          `Minggu ${week.weekIndex}: sesi kualitas berurutan (hari ${qualityDays[index - 1]} dan ${qualityDays[index]}).`,
        );
      }
    }
  }

  return [...new Set(warnings)];
}

export function lastWorkingVolume(plan: TrainingPlan): number {
  const working = plan.weeks.filter((week) => week.phase !== "deload");
  const source = working[working.length - 1] ?? plan.weeks[plan.weeks.length - 1];
  return source?.targetVolumeKm ?? 0;
}
