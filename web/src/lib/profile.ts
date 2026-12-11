import type { Activity, AthleteProfile, DailyMetric } from "./types";

export function effectiveMaxHr(profile: AthleteProfile): number {
  if (profile.maxHr != null && profile.maxHr > 120) return profile.maxHr;
  const estimated = Math.round(208 - 0.7 * profile.age);
  return Math.min(Math.max(estimated, 150), 210);
}

export function effectiveRestingHr(profile: AthleteProfile): number {
  if (profile.restingHr != null && profile.restingHr > 30) return profile.restingHr;
  return 60;
}

export function hasInjuryNotes(profile: AthleteProfile): boolean {
  return (profile.injuryNotes ?? "").trim().length > 0;
}

export function sessionsPerWeek(profile: AthleteProfile): number {
  return Math.min(Math.max(profile.daysAvailable.length, 2), 7);
}

export function profileToAiJson(
  profile: AthleteProfile,
  recentBest?: { distanceKm: number; timeSec: number } | null,
): Record<string, unknown> {
  return {
    age: profile.age,
    sex: profile.sex,
    weightKg: profile.weightKg,
    goalDistance: profile.goal,
    raceDate: profile.raceDate,
    targetTimeSec: profile.targetTimeSec ?? null,
    daysAvailable: profile.daysAvailable,
    injuryNotes: profile.injuryNotes ?? "",
    recentBest: recentBest ?? null,
  };
}

export function activityToAiJson(activity: Activity): Record<string, unknown> {
  return {
    date: activity.startDate.slice(0, 10),
    type: activity.type,
    distanceKm: Number((activity.distanceM / 1000).toFixed(2)),
    paceSecPerKm: activity.paceSecPerKm ?? null,
    avgHr: activity.avgHr == null ? null : Math.round(activity.avgHr),
    elevationM: activity.elevationM == null ? null : Math.round(activity.elevationM),
  };
}

export function latestMetric(metrics: DailyMetric[]): DailyMetric | null {
  return metrics.length === 0 ? null : metrics[metrics.length - 1];
}

export function formOf(metric: DailyMetric | null): number {
  return metric ? metric.ctl - metric.atl : 0;
}

export function acwrLabel(acwr: number): string {
  if (acwr <= 0) return "belum cukup data";
  if (acwr < 0.8) return "undulating";
  if (acwr <= 1.3) return "optimal";
  if (acwr <= 1.5) return "elevated";
  return "high risk";
}

export function generateBackendKey(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
