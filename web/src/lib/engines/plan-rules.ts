import { GOALS, SESSION_META } from "../domain";
import type { PlanPayload, PlanRequest, PlanPhase, RuleViolation, WeekSpec } from "../types";

export const MAX_QUALITY_SESSIONS = 2;
export const MAX_WEEKLY_INCREASE = 0.1;
export const MAX_LONG_RUN_SHARE = 0.35;
export const MAX_TAPER_SHARE = 0.65;
export const VOLUME_TOLERANCE = 0.1;

function findWeek(weeks: WeekSpec[], phase: PlanPhase): WeekSpec[] {
  return weeks.filter((week) => week.phase === phase);
}

export function validatePlan(plan: PlanPayload, request: PlanRequest): RuleViolation[] {
  const violations: RuleViolation[] = [];
  if (plan.weeks.length === 0) {
    return [{ code: "empty_plan", message: "Rencana tidak berisi satu minggu pun." }];
  }

  const taperWeeks = findWeek(plan.weeks, "taper");
  const peakVolume = plan.weeks
    .filter((week) => week.phase !== "taper")
    .reduce((value, week) => Math.max(value, week.targetVolumeKm), 0);

  let previous: WeekSpec | null = null;
  for (const week of plan.weeks) {
    const index = week.weekIndex;
    if (week.sessions.length === 0) {
      violations.push({ code: "empty_week", message: "Minggu tanpa sesi.", weekIndex: index });
    }

    const days = week.sessions.map((session) => session.dayOfWeek);
    if (new Set(days).size !== days.length) {
      violations.push({
        code: "duplicate_day",
        message: "Ada dua sesi pada hari yang sama.",
        weekIndex: index,
      });
    }

    for (const session of week.sessions) {
      if (session.dayOfWeek < 1 || session.dayOfWeek > 7) {
        violations.push({
          code: "bad_day",
          message: `dayOfWeek harus 1-7, ditemukan ${session.dayOfWeek}.`,
          weekIndex: index,
        });
      }
      if (session.title.trim().length === 0) {
        violations.push({ code: "missing_title", message: "Sesi tanpa judul.", weekIndex: index });
      }
    }

    if (!week.sessions.some((session) => session.type === "rest")) {
      violations.push({
        code: "rest_missing",
        message: "Tidak ada hari istirahat penuh di minggu ini.",
        weekIndex: index,
      });
    }

    const quality = week.sessions.filter((session) => SESSION_META[session.type].quality);
    if (quality.length > MAX_QUALITY_SESSIONS) {
      violations.push({
        code: "quality_overload",
        message: `${quality.length} sesi kualitas, maksimal ${MAX_QUALITY_SESSIONS}.`,
        weekIndex: index,
      });
    }
    const qualityDays = quality.map((session) => session.dayOfWeek).sort((a, b) => a - b);
    for (let position = 1; position < qualityDays.length; position += 1) {
      if (qualityDays[position] - qualityDays[position - 1] <= 1) {
        violations.push({
          code: "quality_consecutive",
          message: `Sesi kualitas berurutan pada hari ${qualityDays[position - 1]} dan ${qualityDays[position]}.`,
          weekIndex: index,
        });
      }
    }

    const longs = week.sessions.filter((session) => session.type === "long");
    if (longs.length !== 1 && week.sessions.some((session) => SESSION_META[session.type].run)) {
      violations.push({
        code: "long_run_count",
        message: `Harus ada tepat satu long run, ditemukan ${longs.length}.`,
        weekIndex: index,
      });
    } else if (longs.length === 1 && week.targetVolumeKm > 0) {
      const longKm = longs[0].distanceKm ?? 0;
      if (longKm > week.targetVolumeKm * MAX_LONG_RUN_SHARE + 0.5) {
        violations.push({
          code: "long_run_share",
          message: `Long run ${longKm.toFixed(1)} km melebihi 35% dari ${week.targetVolumeKm.toFixed(1)} km.`,
          weekIndex: index,
        });
      }
    }

    if (week.targetVolumeKm > 0) {
      const sum = week.sessions.reduce((value, session) => value + (session.distanceKm ?? 0), 0);
      const tolerance = Math.max(1, week.targetVolumeKm * VOLUME_TOLERANCE);
      if (Math.abs(sum - week.targetVolumeKm) > tolerance) {
        violations.push({
          code: "volume_mismatch",
          message: `Total jarak ${sum.toFixed(1)} km tidak cocok dengan target ${week.targetVolumeKm.toFixed(1)} km.`,
          weekIndex: index,
        });
      }
    }

    if (request.daysAvailable.length > 0) {
      for (const session of week.sessions) {
        if (SESSION_META[session.type].run && !request.daysAvailable.includes(session.dayOfWeek)) {
          violations.push({
            code: "unavailable_day",
            message: `${session.title} dijadwalkan pada hari ${session.dayOfWeek} yang tidak tersedia.`,
            weekIndex: index,
          });
        }
      }
    }

    if (
      previous != null &&
      week.phase !== "taper" &&
      previous.phase !== "deload" &&
      previous.targetVolumeKm > 0 &&
      week.targetVolumeKm > previous.targetVolumeKm * (1 + MAX_WEEKLY_INCREASE) + 0.01
    ) {
      violations.push({
        code: "volume_jump",
        message: `Volume naik ${((week.targetVolumeKm / previous.targetVolumeKm - 1) * 100).toFixed(1)}% dari minggu sebelumnya (maksimal 10%).`,
        weekIndex: index,
      });
    }
    previous = week;
  }

  const expectedTaper = plan.weeks.length >= 6 ? GOALS[request.goal].taperWeeks : 1;
  if (taperWeeks.length < expectedTaper) {
    violations.push({
      code: "taper_short",
      message: `Butuh ${expectedTaper} minggu taper, hanya ada ${taperWeeks.length}.`,
    });
  }
  for (const week of taperWeeks) {
    if (peakVolume > 0 && week.targetVolumeKm > peakVolume * MAX_TAPER_SHARE + 0.5) {
      violations.push({
        code: "taper_too_high",
        message: `Volume taper ${week.targetVolumeKm.toFixed(1)} km di atas 65% volume puncak (${peakVolume.toFixed(1)} km).`,
        weekIndex: week.weekIndex,
      });
    }
  }

  const indices = plan.weeks.map((week) => week.weekIndex);
  for (let position = 0; position < indices.length; position += 1) {
    if (indices[position] !== position + 1) {
      violations.push({
        code: "week_order",
        message: `weekIndex harus berurutan dari 1, ditemukan ${indices[position]} pada posisi ${position + 1}.`,
        weekIndex: indices[position],
      });
      break;
    }
  }

  return violations;
}

export function isValidPlan(plan: PlanPayload, request: PlanRequest): boolean {
  return validatePlan(plan, request).length === 0;
}
