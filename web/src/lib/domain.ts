import type {
  GoalDistance,
  PlanMode,
  PlanPhase,
  SessionStatus,
  SessionType,
  Sex,
} from "./types";

export const MODE_META: Record<
  PlanMode,
  { label: string; short: string; description: string }
> = {
  race: {
    label: "Kejar lomba",
    short: "Lomba",
    description:
      "Periodisasi menuju tanggal lomba: base, build, peak, lalu taper.",
  },
  daily: {
    label: "Latihan harian",
    short: "Harian",
    description:
      "Jadwal mingguan berulang untuk easy run, long run, kualitas, dan hari istirahat.",
  },
};

export function parsePlanMode(value?: string | null): PlanMode {
  return (value ?? "").toLowerCase() === "daily" ? "daily" : "race";
}

export interface GoalMeta {
  label: string;
  shortLabel: string;
  raceKm: number;
  minWeeklyKm: number;
  taperWeeks: number;
  maxSessionsPerWeek: number;
  defaultGoalPace: number;
}

export const GOALS: Record<GoalDistance, GoalMeta> = {
  "5K": {
    label: "5K",
    shortLabel: "5K",
    raceKm: 5,
    minWeeklyKm: 15,
    taperWeeks: 1,
    maxSessionsPerWeek: 4,
    defaultGoalPace: 300,
  },
  "10K": {
    label: "10K",
    shortLabel: "10K",
    raceKm: 10,
    minWeeklyKm: 20,
    taperWeeks: 1,
    maxSessionsPerWeek: 5,
    defaultGoalPace: 330,
  },
  HALF: {
    label: "Half marathon",
    shortLabel: "21K",
    raceKm: 21.0975,
    minWeeklyKm: 30,
    taperWeeks: 2,
    maxSessionsPerWeek: 6,
    defaultGoalPace: 355,
  },
  FULL: {
    label: "Marathon",
    shortLabel: "42K",
    raceKm: 42.195,
    minWeeklyKm: 40,
    taperWeeks: 2,
    maxSessionsPerWeek: 6,
    defaultGoalPace: 385,
  },
};

export const GOAL_ORDER: GoalDistance[] = ["5K", "10K", "HALF", "FULL"];

export function parseGoalDistance(value?: string | null): GoalDistance {
  switch ((value ?? "").toUpperCase()) {
    case "5K":
      return "5K";
    case "HALF":
    case "HALF_MARATHON":
    case "21K":
      return "HALF";
    case "FULL":
    case "MARATHON":
    case "42K":
      return "FULL";
    case "10K":
    default:
      return "10K";
  }
}

export function parseSex(value?: string | null): Sex {
  return value?.toLowerCase() === "female" || value?.toLowerCase() === "wanita"
    ? "female"
    : "male";
}

export function sexLabel(sex: Sex): string {
  return sex === "male" ? "Pria" : "Wanita";
}

export const PHASE_META: Record<
  PlanPhase,
  { label: string; description: string; tone: "cyan" | "volt" | "warn" | "violet" | "ok" }
> = {
  base: {
    label: "Base",
    description: "Membangun basis aerobik",
    tone: "cyan",
  },
  build: {
    label: "Build",
    description: "Menambah ambang dan kecepatan",
    tone: "volt",
  },
  peak: {
    label: "Peak",
    description: "Mengasah VO2max dan race pace",
    tone: "warn",
  },
  taper: {
    label: "Taper",
    description: "Mengurangi volume, menjaga intensitas",
    tone: "violet",
  },
  deload: {
    label: "Deload",
    description: "Minggu pemulihan, volume turun 30%",
    tone: "ok",
  },
};

export const SESSION_META: Record<
  SessionType,
  { label: string; zone: string | null; quality: boolean; run: boolean }
> = {
  easy: { label: "Easy run", zone: "Z2", quality: false, run: true },
  long: { label: "Long run", zone: "Z2", quality: false, run: true },
  tempo: { label: "Tempo", zone: "Z3", quality: true, run: true },
  interval: { label: "Interval", zone: "Z4", quality: true, run: true },
  recovery: { label: "Recovery", zone: "Z1", quality: false, run: true },
  rest: { label: "Istirahat", zone: null, quality: false, run: false },
  cross: { label: "Cross training", zone: "Z1", quality: false, run: false },
};

export const SESSION_TYPES: SessionType[] = [
  "easy",
  "long",
  "tempo",
  "interval",
  "recovery",
  "rest",
  "cross",
];

export function parseSessionType(value?: string | null): SessionType {
  const normalised = (value ?? "").toLowerCase();
  return (SESSION_TYPES as string[]).includes(normalised)
    ? (normalised as SessionType)
    : "easy";
}

export function isQuality(type: SessionType): boolean {
  return SESSION_META[type].quality;
}

export function isRest(type: SessionType): boolean {
  return type === "rest";
}

export function isRun(type: SessionType): boolean {
  return SESSION_META[type].run;
}

export const PHASES: PlanPhase[] = ["base", "build", "peak", "taper", "deload"];

export function parsePlanPhase(value?: string | null): PlanPhase {
  const normalised = (value ?? "").toLowerCase();
  return (PHASES as string[]).includes(normalised)
    ? (normalised as PlanPhase)
    : "base";
}

export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = {
  pending: "Belum",
  completed: "Selesai",
  skipped: "Lewat",
};

export function parseSessionStatus(value?: string | null): SessionStatus {
  const normalised = (value ?? "").toLowerCase();
  if (normalised === "completed" || normalised === "skipped") return normalised;
  return "pending";
}
