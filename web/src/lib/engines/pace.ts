import { GOALS } from "../domain";
import type { GoalDistance, SessionType } from "../types";

const PACE_FACTOR: Partial<Record<SessionType, number>> = {
  recovery: 1.45,
  easy: 1.32,
  long: 1.24,
  tempo: 1.06,
  interval: 0.96,
};

const ZONE_BOUNDS: Record<string, [number, number]> = {
  Z1: [0.5, 0.6],
  Z2: [0.6, 0.7],
  Z3: [0.7, 0.8],
  Z4: [0.8, 0.9],
  Z5: [0.9, 1.0],
};

export function paceFor(goalPaceSecPerKm: number, type: SessionType): number | null {
  const factor = PACE_FACTOR[type];
  return factor == null ? null : Math.round(goalPaceSecPerKm * factor);
}

export function hrRangeFor(zone: string | null | undefined, maxHr: number): string {
  if (!zone) return "—";
  const bounds = ZONE_BOUNDS[zone];
  if (!bounds) return "—";
  const low = Math.round(maxHr * bounds[0]);
  const high = Math.round(maxHr * bounds[1]);
  return `${zone} · ${low}-${high} bpm`;
}

export function lowBpmFor(zone: string | null | undefined, maxHr: number): number {
  const bounds = zone ? ZONE_BOUNDS[zone] : undefined;
  return bounds ? Math.round(maxHr * bounds[0]) : 0;
}

export function riegel(input: {
  fromKm: number;
  fromSec: number;
  toKm: number;
}): number {
  const { fromKm, fromSec, toKm } = input;
  if (fromKm <= 0 || fromSec <= 0 || toKm <= 0) return 0;
  return Math.round(fromSec * (toKm / fromKm) ** 1.06);
}

export function goalPaceFromTarget(input: {
  raceKm: number;
  targetTimeSec?: number | null;
}): number | null {
  const { raceKm, targetTimeSec } = input;
  if (targetTimeSec == null || targetTimeSec <= 0 || raceKm <= 0) return null;
  const pace = Math.round(targetTimeSec / raceKm);
  return Math.min(Math.max(pace, 150), 600);
}

export function defaultGoalPace(goal: GoalDistance): number {
  return GOALS[goal].defaultGoalPace;
}

export function maxHrForAge(age: number): number {
  return Math.min(Math.max(Math.round(208 - 0.7 * age), 150), 210);
}

export function durationFor(km: number, paceSecPerKm?: number | null): number {
  if (paceSecPerKm == null || paceSecPerKm <= 0) return 30;
  return Math.min(Math.max(Math.round((km * paceSecPerKm) / 60), 5), 300);
}
