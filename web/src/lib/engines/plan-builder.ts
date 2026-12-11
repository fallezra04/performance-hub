import { GOALS, PHASE_META, SESSION_META } from "../domain";
import { formatDateLong, formatDistance, formatPacePerKm, mondayOf, parseIsoDate, roundTo } from "../format";
import type {
  GoalDistance,
  PlanPayload,
  PlanPhase,
  PlanRequest,
  SessionSpec,
  SessionType,
  WeekSpec,
} from "../types";
import { defaultGoalPace, goalPaceFromTarget, riegel } from "./pace";
import { sessionSpecFor } from "./session-spec";

export const ENGINE_VERSION = "rules-1.0.0";
export const MAX_WEEKS = 24;
export const MIN_WEEKS = 4;

function round05(value: number): number {
  return Math.round(value * 2) / 2;
}

export function weeksAvailable(request: PlanRequest): number {
  if (!request.raceDate) return MIN_WEEKS;
  const start = mondayOf(parseIsoDate(request.startDate));
  const days = Math.round((parseIsoDate(request.raceDate).getTime() - start.getTime()) / 86_400_000);
  return Math.ceil(days / 7);
}

function baseWeekly(request: PlanRequest, warnings: string[]): number {
  const meta = GOALS[request.goal];
  const floor = meta.minWeeklyKm * 0.6;
  const ceiling = meta.minWeeklyKm * 2.4;

  let base = request.recentWeeklyKm > 0 ? request.recentWeeklyKm : meta.minWeeklyKm * 0.75;

  if (request.recentWeeklyKm <= 0) {
    warnings.push(
      `Belum ada data volume 4 minggu terakhir. Rencana dimulai dari ${meta.minWeeklyKm * 0.75} km/minggu.`,
    );
  }
  if (base < floor) base = floor;
  if (base > ceiling) base = ceiling;

  if (request.acwr > 1.3) {
    base *= 0.85;
    warnings.push(
      `ACWR ${request.acwr.toFixed(2)} di atas 1.3. Minggu pertama dikurangi 15% untuk menurunkan risiko cedera.`,
    );
  }

  return round05(base);
}

function phaseSequence(totalWeeks: number, goal: GoalDistance): PlanPhase[] {
  const meta = GOALS[goal];
  const taperWeeks = totalWeeks >= 6 ? Math.min(meta.taperWeeks, 2) : 1;
  const remaining = totalWeeks - taperWeeks;

  let base = Math.max(1, Math.round(remaining * 0.4));
  let peak = remaining >= 6 ? 2 : 1;
  let build = remaining - base - peak;

  if (build < 0) {
    build = 0;
    peak = Math.max(0, remaining - base);
    if (peak === 0) base = remaining;
  }

  const phases: PlanPhase[] = [
    ...Array<PlanPhase>(base).fill("base"),
    ...Array<PlanPhase>(build).fill("build"),
    ...Array<PlanPhase>(peak).fill("peak"),
    ...Array<PlanPhase>(taperWeeks).fill("taper"),
  ];

  for (let index = 3; index < phases.length - taperWeeks; index += 4) {
    if (phases[index] === "base" || phases[index] === "build") phases[index] = "deload";
  }

  while (phases.length < totalWeeks) {
    phases.splice(Math.max(0, phases.length - taperWeeks), 0, "build");
  }

  return phases.slice(0, totalWeeks);
}

function weeklyVolumes(phases: PlanPhase[], base: number, goal: GoalDistance): number[] {
  const cap = Math.max(base, GOALS[goal].minWeeklyKm) * 1.9;
  const taperCount = phases.filter((phase) => phase === "taper").length;
  const volumes: number[] = [];
  let lastWorking = base;
  let peakSeen = base;
  let taperIndex = 0;

  for (let index = 0; index < phases.length; index += 1) {
    const phase = phases[index];
    let volume: number;

    switch (phase) {
      case "base":
      case "build":
        volume = index === 0 ? base : lastWorking * 1.07;
        volume = Math.min(volume, cap);
        lastWorking = volume;
        peakSeen = Math.max(peakSeen, volume);
        break;
      case "peak":
        volume = Math.min(lastWorking * 1.03, cap);
        lastWorking = volume;
        peakSeen = Math.max(peakSeen, volume);
        break;
      case "deload":
        volume = lastWorking * 0.7;
        break;
      case "taper": {
        const factor = taperCount >= 2 ? (taperIndex === 0 ? 0.63 : 0.45) : 0.6;
        volume = peakSeen * factor;
        taperIndex += 1;
        break;
      }
    }

    volumes.push(round05(volume));
  }

  return volumes;
}

function normaliseDays(days: number[]): number[] {
  const set = new Set(days.filter((day) => day >= 1 && day <= 7));
  if (set.size === 0) return [2, 4, 6];
  return [...set].sort((a, b) => a - b);
}

function runDays(days: number[], targetSessions: number): number[] {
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

function qualityDays(runDayList: number[], longDay: number, count: number): number[] {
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


function buildWeek(input: {
  weekIndex: number;
  phase: PlanPhase;
  volume: number;
  runDayList: number[];
  goalPace: number;
}): SessionSpec[] {
  const { phase, volume, runDayList, goalPace } = input;
  const longDay = runDayList[runDayList.length - 1];

  const qualityCount =
    phase === "base"
      ? runDayList.length >= 4
        ? 1
        : 0
      : phase === "build"
        ? runDayList.length >= 4
          ? 2
          : runDayList.length === 3
            ? 1
            : 0
        : phase === "peak"
          ? runDayList.length >= 3
            ? 2
            : 1
          : phase === "taper"
            ? runDayList.length >= 3
              ? 1
              : 0
            : 0;

  const qualityDayList = qualityDays(runDayList, longDay, qualityCount);

  const types = new Map<number, SessionType>([[longDay, "long"]]);
  qualityDayList.forEach((day, index) => {
    if (phase === "peak") {
      types.set(day, index === 0 ? "interval" : "tempo");
    } else {
      types.set(day, index === 0 ? "tempo" : "interval");
    }
  });

  const allocation = new Map<number, number>();
  allocation.set(longDay, Math.min(volume * 0.3, 34));
  qualityDayList.forEach((day, index) => {
    allocation.set(day, volume * (index === 0 ? 0.15 : 0.12));
  });

  const fillerDays = runDayList.filter((day) => !allocation.has(day));
  const allocated = [...allocation.values()].reduce((a, b) => a + b, 0);
  const remainder = volume - allocated;

  if (fillerDays.length > 0) {
    const perDay = Math.max(remainder / fillerDays.length, 1);
    for (const day of fillerDays) {
      allocation.set(day, perDay);
      types.set(day, phase === "deload" ? "recovery" : "easy");
    }
  } else if (allocation.size > 0) {
    let extra = Math.max(0, remainder);
    const longCap = volume * 0.34;
    const longAdd = Math.min(Math.max(0, longCap - (allocation.get(longDay) ?? 0)), extra);
    allocation.set(longDay, (allocation.get(longDay) ?? 0) + longAdd);
    extra -= longAdd;

    const others = [...allocation.keys()].filter((day) => day !== longDay);
    if (extra > 0.001) {
      if (others.length === 0) {
        allocation.set(longDay, (allocation.get(longDay) ?? 0) + extra);
      } else {
        const share = extra / others.length;
        for (const day of others) allocation.set(day, (allocation.get(day) ?? 0) + share);
      }
    }
  }

  const rounded = new Map<number, number>();
  for (const [day, km] of allocation) rounded.set(day, Math.max(1, round05(km)));

  const sum = [...rounded.values()].reduce((a, b) => a + b, 0);
  const diff = volume - sum;
  if (Math.abs(diff) > 0.001) {
    const adjustCandidates = [...allocation.keys()].filter((day) =>
      types.has(day) ? SESSION_META[types.get(day)!].quality : false,
    );
    const adjustDay =
      fillerDays.length > 0
        ? fillerDays[0]
        : adjustCandidates.length > 0
          ? adjustCandidates[0]
          : longDay;
    rounded.set(
      adjustDay,
      Math.max(1, roundTo((rounded.get(adjustDay) ?? 1) + diff, 2)),
    );
  }

  const sessions: SessionSpec[] = [];
  for (let day = 1; day <= 7; day += 1) {
    const type = types.get(day);
    if (type == null || !rounded.has(day)) {
      sessions.push({
        dayOfWeek: day,
        type: "rest",
        title: "Istirahat",
        description: "Tidur 7-9 jam. Mobilitas ringan 10 menit bila badan kaku.",
        rationale: "Adaptasi latihan terjadi saat istirahat, bukan saat sesi.",
      });
      continue;
    }
    sessions.push(
      sessionSpecFor({
        type,
        day,
        km: rounded.get(day)!,
        phase,
        goalPace,
      }),
    );
  }

  return sessions;
}

export function goalPaceFor(request: PlanRequest): number {
  const fromTarget = goalPaceFromTarget({
    raceKm: GOALS[request.goal].raceKm,
    targetTimeSec: request.targetTimeSec,
  });
  if (fromTarget != null) return fromTarget;

  const bestKm = request.recentBestDistanceKm;
  const bestSec = request.recentBestTimeSec;
  if (bestKm != null && bestKm > 0 && bestSec != null && bestSec > 0) {
    const predicted = riegel({ fromKm: bestKm, fromSec: bestSec, toKm: GOALS[request.goal].raceKm });
    if (predicted > 0) {
      return Math.min(Math.max(Math.round(predicted / GOALS[request.goal].raceKm), 210), 540);
    }
  }
  return defaultGoalPace(request.goal);
}

function summary(
  request: PlanRequest,
  totalWeeks: number,
  phases: PlanPhase[],
  volumes: number[],
  goalPace: number,
): string {
  const count = (phase: PlanPhase) => phases.filter((value) => value === phase).length;
  const peak = volumes.length === 0 ? 0 : Math.max(...volumes);
  return [
    `Rencana ${GOALS[request.goal].label} ${totalWeeks} minggu`,
    `base ${count("base")}, build ${count("build")}, peak ${count("peak")}, taper ${count("taper")}`,
    `volume puncak ${formatDistance(peak)}/minggu`,
    `pace lomba target ${formatPacePerKm(goalPace)}`,
    request.raceDate ? `lomba ${formatDateLong(request.raceDate)}` : "tanpa tanggal lomba",
  ].join(". ") + ".";
}

export function buildPlan(request: PlanRequest): PlanPayload {
  const warnings: string[] = [];

  let totalWeeks = weeksAvailable(request);
  if (totalWeeks < MIN_WEEKS) {
    totalWeeks = MIN_WEEKS;
    warnings.push(
      "Waktu menuju lomba kurang dari 4 minggu. Rencana dipadatkan; pertimbangkan lomba yang lebih realistis.",
    );
  }
  if (totalWeeks > MAX_WEEKS) {
    totalWeeks = MAX_WEEKS;
    warnings.push(`Rencana dibatasi ${MAX_WEEKS} minggu agar progres tetap terkontrol.`);
  }

  const base = baseWeekly(request, warnings);
  const phases = phaseSequence(totalWeeks, request.goal);
  const volumes = weeklyVolumes(phases, base, request.goal);
  const goalPace = goalPaceFor(request);
  const days = normaliseDays(request.daysAvailable);
  const sessionsPerWeek = Math.min(
    Math.max(request.sessionsPerWeek, 2),
    GOALS[request.goal].maxSessionsPerWeek,
  );

  const weeks: WeekSpec[] = [];
  for (let index = 0; index < totalWeeks; index += 1) {
    const phase = phases[index];
    const volume = volumes[index];
    const daysForWeek = runDays(days, sessionsPerWeek);
    weeks.push({
      weekIndex: index + 1,
      phase,
      targetVolumeKm: volume,
      focus: PHASE_META[phase].description,
      sessions: buildWeek({
        weekIndex: index + 1,
        phase,
        volume,
        runDayList: daysForWeek,
        goalPace,
      }),
    });
  }

  if (request.hasInjuryHistory) {
    warnings.push(
      "Ada riwayat cedera. Hentikan sesi bila nyeri di atas 3/10 dan ganti dengan recovery.",
    );
  }
  if (base + 0.01 < GOALS[request.goal].minWeeklyKm * 0.7) {
    warnings.push(
      `Volume awal di bawah basis aman untuk ${GOALS[request.goal].label}. Naikkan perlahan dan jangan lompat sesi.`,
    );
  }

  return {
    summary: summary(request, totalWeeks, phases, volumes, goalPace),
    weeks,
    warnings,
  };
}
