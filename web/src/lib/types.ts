export type Sex = "male" | "female";
export type GoalDistance = "5K" | "10K" | "HALF" | "FULL";
export type PlanMode = "race" | "daily";
export type PlanPhase = "base" | "build" | "peak" | "taper" | "deload";
export type SessionType =
  | "easy"
  | "long"
  | "tempo"
  | "interval"
  | "recovery"
  | "rest"
  | "cross";
export type SessionStatus = "pending" | "completed" | "skipped";

export interface AthleteProfile {
  name: string;
  age: number;
  sex: Sex;
  weightKg: number;
  restingHr?: number | null;
  maxHr?: number | null;
  goal: GoalDistance;
  mode: PlanMode;
  raceDate: string | null;
  targetTimeSec?: number | null;
  daysAvailable: number[];
  injuryNotes?: string | null;
  backendKey: string;
  createdAt: string;
}

export interface Activity {
  stravaId: number;
  startDate: string;
  type: string;
  distanceM: number;
  movingTimeS: number;
  paceSecPerKm?: number | null;
  avgHr?: number | null;
  maxHr?: number | null;
  elevationM?: number | null;
  relativeEffort?: number | null;
  trimp: number;
}

export interface DailyMetric {
  date: string;
  load: number;
  ctl: number;
  atl: number;
  acwr: number;
  monotony?: number | null;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface SessionSpec {
  dayOfWeek: number;
  type: SessionType;
  title: string;
  description: string;
  rationale: string;
  distanceKm?: number | null;
  durationMin?: number | null;
  targetPaceSecPerKm?: number | null;
  targetZone?: string | null;
}

export interface WeekSpec {
  weekIndex: number;
  phase: PlanPhase;
  targetVolumeKm: number;
  focus: string;
  sessions: SessionSpec[];
}

export interface PlanPayload {
  summary: string;
  weeks: WeekSpec[];
  warnings: string[];
}

export interface TrainingSession extends SessionSpec {
  id: string;
  planId: string;
  date: string;
  status: SessionStatus;
  rpe?: number | null;
  pain?: number | null;
  notes?: string | null;
}

export interface PlanWeek {
  weekIndex: number;
  phase: PlanPhase;
  targetVolumeKm: number;
  focus: string;
  sessions: TrainingSession[];
}

export interface TrainingPlan {
  id: string;
  mode: PlanMode;
  goal: GoalDistance;
  raceDate: string | null;
  startDate: string;
  targetTimeSec?: number | null;
  goalPaceSecPerKm?: number | null;
  daysAvailable: number[];
  engineVersion: string;
  modelUsed?: string | null;
  isFallback: boolean;
  summary: string;
  warnings: string[];
  weeks: PlanWeek[];
  createdAt: string;
  isActive: boolean;
}

export interface PlanRequest {
  mode: PlanMode;
  startDate: string;
  raceDate: string | null;
  goal: GoalDistance;
  daysAvailable: number[];
  sessionsPerWeek: number;
  recentWeeklyKm: number;
  acwr: number;
  targetTimeSec?: number | null;
  recentBestDistanceKm?: number | null;
  recentBestTimeSec?: number | null;
  hasInjuryHistory: boolean;
}

export interface RuleViolation {
  code: string;
  message: string;
  weekIndex?: number;
}

export interface PlanGenerationResult {
  plan: TrainingPlan;
  usedAi: boolean;
  aiError?: string | null;
  ruleViolations: RuleViolation[];
}

export interface AiPlanResponse {
  plan: PlanPayload;
  modelUsed?: string | null;
  fallback: boolean;
}

export interface AppData {
  version: 1;
  profile: AthleteProfile | null;
  connected: boolean;
  activities: Activity[];
  metrics: DailyMetric[];
  plan: TrainingPlan | null;
  chat: ChatMessage[];
  kv: Record<string, string>;
}

export interface SyncResult {
  fetched: number;
  total: number;
  syncedAt: string;
}

export interface StravaStatus {
  connected: boolean;
  athleteId?: number;
  expiresAt?: number;
}
