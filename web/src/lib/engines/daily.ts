import { GOALS, SESSION_META } from "../domain";
import { formatDistance, weekdayName } from "../format";
import type {
  GoalDistance,
  PlanPayload,
  PlanPhase,
  PlanRequest,
  SessionSpec,
  SessionType,
  WeekSpec,
} from "../types";
import { sessionSpecFor } from "./session-spec";

export const DAILY_ENGINE_VERSION = "daily-1.0.0";
export const DAILY_BLOCK_WEEKS = 8;
export const DAILY_EXTEND_WEEKS = 4;

function round05(value: number): number {
  return Math.round(value * 2) / 2;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

export function dailyPhaseFor(weekIndex: number): PlanPhase {
  if (weekIndex % 4 === 0) return "deload";
  return weekIndex === 1 ? "base" : "build";
}

export function dailyFocusFor(phase: PlanPhase): string {
  if (phase === "deload") {
    return "Minggu pemulihan: volume turun sekitar 30%. Tidur dan mobilitas jadi prioritas.";
  }
  if (phase === "base") {
    return "Bangun ritme: easy run mendominasi, long run tetap nyaman.";
  }
  return "Naikkan beban perlahan, jaga satu hari istirahat penuh.";
}

function normaliseDays(days: number[]): number[] {
  const set = new Set(days.filter((day) => day >= 1 && day <= 7));
  if (set.size === 0) return [2, 4, 6];
  return [...set].sort((a, b) => a - b);
}

function pickRunDays(days: number[], targetSessions: number): number[] {
  const target = Math.min(targetSessions, days.length);
  if (target >= days.length) return [...days];

  const picked = new Set<number>([days[days.length - 1]]);
  const candidates = days.slice(0, days.length - 1);
  for (let index = 0; index < target - 1; index += 1) {
    const pick = Math.floor(((index + 1) * candidates.length) / target);
    picked.add(candidates[Math.min(Math.max(pick, 0), candidates.length - 1)]);
  }
  return [...picked].sort((a, b) => a - b);
}

function chooseQualityDays(
  runDayList: number[],
  longDay: number,
  count: number,
): number[] {
  if (count <= 0 || runDayList.length < 3) return [];

  let pool = runDayList.filter((day) => day !== longDay && day !== longDay - 1);
  if (pool.length === 0) pool = runDayList.filter((day) => day !== longDay);

  const picked: number[] = [];
  for (const day of [2, 4, 3, 5, 6, 1, 7]) {
    if (picked.length >= count) break;
    if (!pool.includes(day)) continue;
    if (picked.some((value) => Math.abs(value - day) === 1)) continue;
    picked.push(day);
  }
  for (const day of pool) {
    if (picked.length >= count) break;
    if (picked.includes(day)) continue;
    if (picked.some((value) => Math.abs(value - day) === 1)) continue;
    picked.push(day);
  }
  return picked.sort((a, b) => a - b);
}

export function assignDailyTypes(
  daysAvailable: number[],
  phase: PlanPhase,
  goal: GoalDistance,
): {
  types: Map<number, SessionType>;
  runDays: number[];
  longDay: number;
  qualityDays: number[];
} {
  const days = normaliseDays(daysAvailable);
  const runDays = pickRunDays(days, GOALS[goal].maxSessionsPerWeek);
  const longDay = runDays[runDays.length - 1];
  const qualityCount =
    phase === "deload" ? 0 : runDays.length >= 4 ? 2 : runDays.length === 3 ? 1 : 0;
  const qualityDays = chooseQualityDays(runDays, longDay, qualityCount);

  const types = new Map<number, SessionType>();
  for (let day = 1; day <= 7; day += 1) types.set(day, "rest");
  qualityDays.forEach((day, index) => {
    types.set(day, index === 0 ? "tempo" : "interval");
  });
  for (const day of runDays) {
    if (types.get(day) === "rest") {
      types.set(day, phase === "deload" ? "recovery" : "easy");
    }
  }
  types.set(longDay, "long");

  return { types, runDays, longDay, qualityDays };
}

export function previewDailyPattern(
  daysAvailable: number[],
  goal: GoalDistance,
): Map<number, SessionType> {
  return assignDailyTypes(daysAvailable, "base", goal).types;
}

export function allocateDistances(
  volume: number,
  types: Map<number, SessionType>,
): Map<number, number> {
  const allocation = new Map<number, number>();
  const runDays = [...types.entries()]
    .filter(([, type]) => SESSION_META[type].run)
    .map(([day]) => day)
    .sort((a, b) => a - b);

  if (runDays.length === 0) return allocation;

  const longDays = runDays.filter((day) => types.get(day) === "long");
  const longDay = longDays[0] ?? runDays[runDays.length - 1];
  const qualityDays = runDays.filter((day) => {
    const type = types.get(day);
    return type === "tempo" || type === "interval";
  });

  allocation.set(longDay, Math.min(volume * 0.3, 34));
  qualityDays.forEach((day, index) => {
    allocation.set(day, volume * (index === 0 ? 0.15 : 0.12));
  });

  const fillerDays = runDays.filter((day) => !allocation.has(day));
  const allocated = [...allocation.values()].reduce((a, b) => a + b, 0);
  const remainder = volume - allocated;

  if (fillerDays.length > 0) {
    const perDay = Math.max(remainder / fillerDays.length, 1);
    for (const day of fillerDays) allocation.set(day, perDay);
  } else {
    let extra = Math.max(0, remainder);
    const longCap = volume * 0.34;
    const longAdd = Math.min(
      Math.max(0, longCap - (allocation.get(longDay) ?? 0)),
      extra,
    );
    allocation.set(longDay, (allocation.get(longDay) ?? 0) + longAdd);
    extra -= longAdd;

    const others = [...allocation.keys()].filter((day) => day !== longDay);
    if (extra > 0.001) {
      if (others.length === 0) {
        allocation.set(longDay, (allocation.get(longDay) ?? 0) + extra);
      } else {
        const share = extra / others.length;
        for (const day of others) {
          allocation.set(day, (allocation.get(day) ?? 0) + share);
        }
      }
    }
  }

  const rounded = new Map<number, number>();
  for (const [day, km] of allocation) rounded.set(day, Math.max(1, round05(km)));

  const sum = [...rounded.values()].reduce((a, b) => a + b, 0);
  const diff = volume - sum;
  if (Math.abs(diff) > 0.001) {
    const adjustDay = fillerDays[0] ?? qualityDays[0] ?? longDay;
    rounded.set(
      adjustDay,
      Math.max(1, round05((rounded.get(adjustDay) ?? 1) + diff)),
    );
  }

  return rounded;
}

export function buildDailyPlan(
  request: PlanRequest,
  options: {
    weeks: number;
    startWeekIndex: number;
    goalPace: number;
    baselineKm?: number;
  },
): PlanPayload {
  const warnings: string[] = [];
  const meta = GOALS[request.goal];
  const ceiling = meta.minWeeklyKm * 2.4;
  const floor = meta.minWeeklyKm * 0.6;
  const days = normaliseDays(request.daysAvailable);

  let baseline =
    options.baselineKm ??
    (request.recentWeeklyKm > 0 ? request.recentWeeklyKm : meta.minWeeklyKm * 0.75);

  if (options.baselineKm == null) {
    if (request.recentWeeklyKm <= 0) {
      warnings.push(
        `Belum ada data volume 4 minggu terakhir. Jadwal dimulai dari ${meta.minWeeklyKm * 0.75} km/minggu.`,
      );
    }
    if (request.acwr > 1.3) {
      baseline *= 0.85;
      warnings.push(
        `ACWR ${request.acwr.toFixed(2)} di atas 1.3. Minggu pertama dikurangi 15% agar beban tidak melonjak.`,
      );
    }
    baseline = clamp(baseline, floor, ceiling);
  }

  const runDaysCount = Math.min(days.length, meta.maxSessionsPerWeek);
  if (days.length > runDaysCount) {
    warnings.push(
      `${days.length} hari tersedia, sesi dibatasi ${runDaysCount} per minggu. Sisanya menjadi hari istirahat penuh.`,
    );
  }
  if (request.hasInjuryHistory) {
    warnings.push(
      "Ada riwayat cedera. Hentikan sesi bila nyeri di atas 3/10 dan ganti dengan recovery.",
    );
  }

  const weeks: WeekSpec[] = [];
  let lastWorking = baseline;

  for (let index = 0; index < options.weeks; index += 1) {
    const weekIndex = options.startWeekIndex + index;
    const phase = dailyPhaseFor(weekIndex);

    let volume: number;
    if (phase === "deload") {
      volume = lastWorking * 0.7;
    } else if (index === 0 && options.startWeekIndex === 1) {
      volume = baseline;
    } else {
      volume = Math.min(lastWorking * 1.05, ceiling);
      lastWorking = volume;
    }
    volume = round05(volume);

    const { types, longDay } = assignDailyTypes(days, phase, request.goal);
    const distances = allocateDistances(volume, types);
    const sessions: SessionSpec[] = [];

    for (let day = 1; day <= 7; day += 1) {
      const type = types.get(day) ?? "rest";
      const km = distances.get(day) ?? 0;
      sessions.push(
        sessionSpecFor({
          type,
          day,
          km,
          phase,
          goalPace: options.goalPace,
        }),
      );
    }

    weeks.push({
      weekIndex,
      phase,
      targetVolumeKm: volume,
      focus: dailyFocusFor(phase),
      sessions,
    });

    if (index === 0) {
      warnings.push(
        `Long run otomatis di hari ${weekdayName(longDay)}. Ubah lewat jadwal bila hari itu tidak cocok.`,
      );
    }
  }

  const first = weeks[0];
  const peak = Math.max(...weeks.map((week) => week.targetVolumeKm));
  const summary = [
    `Jadwal harian ${weeks.length} minggu`,
    `${runDaysCount} sesi per minggu`,
    `long run hari ${weekdayName(assignDailyTypes(days, "base", request.goal).longDay)}`,
    `volume ${formatDistance(first?.targetVolumeKm ?? 0)} sampai ${formatDistance(peak)} per minggu`,
    `fokus ${meta.label}`,
  ].join(". ") + ".";

  return { summary, weeks, warnings };
}
