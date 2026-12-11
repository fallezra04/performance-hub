import { addDays, dayOf, isoDate, mondayOf, parseIsoDate, roundTo } from "../format";
import type { Activity, DailyMetric, Sex } from "../types";

export const CTL_WINDOW = 42;
export const ATL_WINDOW = 7;
export const CHRONIC_WINDOW = 28;

export function trimp(input: {
  durationS: number;
  avgHr: number;
  maxHr: number;
  restingHr: number;
  sex: Sex;
}): number {
  const { durationS, avgHr, maxHr, restingHr, sex } = input;
  if (durationS <= 0 || avgHr <= 0) return 0;
  const span = maxHr - restingHr;
  if (span <= 0) return 0;
  const hrr = Math.min(Math.max((avgHr - restingHr) / span, 0), 1);
  const weight =
    sex === "male" ? 0.64 * Math.exp(1.92 * hrr) : 0.86 * Math.exp(1.67 * hrr);
  return (durationS / 60) * hrr * weight;
}

export function withTrimp(
  activities: Activity[],
  input: { maxHr: number; restingHr: number; sex: Sex },
): Activity[] {
  return activities.map((activity) => {
    const hr = activity.avgHr;
    if (hr == null || hr <= 0) return activity;
    const value = trimp({
      durationS: activity.movingTimeS,
      avgHr: hr,
      maxHr: input.maxHr,
      restingHr: input.restingHr,
      sex: input.sex,
    });
    return { ...activity, trimp: roundTo(value) };
  });
}

export function activityLoad(activity: Activity): number {
  return activity.relativeEffort != null && activity.relativeEffort > 0
    ? activity.relativeEffort
    : activity.trimp;
}

export function isRunActivity(activity: Activity): boolean {
  return (
    activity.type === "Run" ||
    activity.type === "TrailRun" ||
    activity.type === "VirtualRun"
  );
}

export function groupDailyLoad(activities: Activity[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const activity of activities) {
    if (!isRunActivity(activity)) continue;
    const key = isoDate(new Date(activity.startDate));
    map.set(key, (map.get(key) ?? 0) + activityLoad(activity));
  }
  return map;
}

function sumLast(values: number[], window: number): number {
  const start = Math.max(0, values.length - window);
  let sum = 0;
  for (let index = start; index < values.length; index += 1) sum += values[index];
  return sum;
}

function monotony(values: number[]): number {
  const window = values.length >= 7 ? values.slice(values.length - 7) : values;
  if (window.length < 2) return 0;
  const mean = window.reduce((a, b) => a + b, 0) / window.length;
  const variance =
    window.reduce((sum, value) => sum + (value - mean) ** 2, 0) / window.length;
  const sd = Math.sqrt(variance);
  if (sd <= 0.0001) return 0;
  return mean / sd;
}

export function buildSeries(input: {
  dailyLoad: Map<string, number>;
  through: Date;
}): DailyMetric[] {
  if (input.dailyLoad.size === 0) return [];

  const days = [...input.dailyLoad.keys()].map(parseIsoDate).sort((a, b) => a.getTime() - b.getTime());
  const start = addDays(mondayOf(days[0]), -27);
  const end = dayOf(input.through);

  const loads: number[] = [];
  const metrics: DailyMetric[] = [];
  let ctl = 0;
  let atl = 0;

  for (let day = start; day.getTime() <= end.getTime(); day = addDays(day, 1)) {
    const load = input.dailyLoad.get(isoDate(day)) ?? 0;
    loads.push(load);
    ctl += (load - ctl) / CTL_WINDOW;
    atl += (load - atl) / ATL_WINDOW;

    const acute = sumLast(loads, ATL_WINDOW);
    const chronic = sumLast(loads, CHRONIC_WINDOW) / 4;
    const acwr = chronic <= 0 ? 0 : acute / chronic;

    metrics.push({
      date: isoDate(day),
      load: roundTo(load),
      ctl: roundTo(ctl),
      atl: roundTo(atl),
      acwr: roundTo(acwr),
      monotony: roundTo(monotony(loads)),
    });
  }

  return metrics;
}

export function latestMetric(metrics: DailyMetric[]): DailyMetric | null {
  return metrics.length === 0 ? null : metrics[metrics.length - 1];
}

export function weeklyVolumes(
  activities: Activity[],
  options: { weeks?: number; now?: Date } = {},
): number[] {
  const weeks = options.weeks ?? 4;
  const reference = mondayOf(options.now ?? new Date());
  return Array.from({ length: weeks }, (_, index) => {
    const start = addDays(reference, -7 * (weeks - index));
    const end = addDays(start, 6);
    let total = 0;
    for (const activity of activities) {
      if (!isRunActivity(activity)) continue;
      const day = dayOf(new Date(activity.startDate));
      if (day.getTime() >= start.getTime() && day.getTime() <= end.getTime()) {
        total += activity.distanceM / 1000;
      }
    }
    return roundTo(total, 1);
  });
}

export function averageWeeklyKm(
  activities: Activity[],
  options: { weeks?: number; now?: Date } = {},
): number {
  const values = weeklyVolumes(activities, { weeks: options.weeks ?? 3, now: options.now });
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function averageWeeklySessions(
  activities: Activity[],
  options: { weeks?: number; now?: Date } = {},
): number {
  const weeks = options.weeks ?? 4;
  const reference = mondayOf(options.now ?? new Date());
  let runs = 0;
  for (const activity of activities) {
    if (!isRunActivity(activity)) continue;
    const day = dayOf(new Date(activity.startDate));
    const diff = Math.round((reference.getTime() - day.getTime()) / 86_400_000);
    if (diff >= 0 && diff < weeks * 7) runs += 1;
  }
  if (weeks <= 0) return 0;
  return Math.round(runs / weeks);
}

export function lastDaysLoad(
  activities: Activity[],
  options: { days?: number; now?: Date } = {},
): number {
  const days = options.days ?? 14;
  const end = dayOf(options.now ?? new Date());
  const start = addDays(end, -(days - 1));
  let total = 0;
  for (const activity of activities) {
    const day = dayOf(new Date(activity.startDate));
    if (day.getTime() >= start.getTime() && day.getTime() <= end.getTime()) {
      total += activityLoad(activity);
    }
  }
  return roundTo(total, 1);
}
