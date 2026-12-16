import { api, ApiError } from "./api-client";
import { normalizeAiModelId } from "./ai-models";
import {
  buildDailyPlan,
  DAILY_BLOCK_WEEKS,
  DAILY_ENGINE_VERSION,
  DAILY_EXTEND_WEEKS,
} from "./engines/daily";
import { buildPlan, goalPaceFor } from "./engines/plan-builder";
import { validatePlan } from "./engines/plan-rules";
import { lastWorkingVolume } from "./plan-edit";
import {
  averageWeeklySessions,
  buildSeries,
  groupDailyLoad,
  isRunActivity,
  lastDaysLoad,
  latestMetric,
  weeklyVolumes,
  withTrimp,
} from "./engines/load";
import { riegel } from "./engines/pace";
import { addDays, dayOf, daysBetween, isoDate, mondayOf, parseIsoDate, roundTo } from "./format";
import {
  activityToAiJson,
  effectiveMaxHr,
  effectiveRestingHr,
  hasInjuryNotes,
  profileToAiJson,
  sessionsPerWeek,
} from "./profile";
import type {
  Activity,
  AppData,
  AthleteProfile,
  ChatMessage,
  DailyMetric,
  PlanGenerationResult,
  PlanPayload,
  PlanRequest,
  PlanWeek,
  TrainingPlan,
  TrainingSession,
} from "./types";

export const STORAGE_KEY = "performancehub.web.v1";

/** Data tamu memakai key lama; akun memakai key terpisah per user id. */
export function dataStorageKey(userId: string | null): string {
  return userId ? `${STORAGE_KEY}.user.${userId}` : STORAGE_KEY;
}

export function emptyData(): AppData {
  return {
    version: 1,
    profile: null,
    connected: false,
    activities: [],
    metrics: [],
    plan: null,
    chat: [],
    kv: {},
  };
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function normalizeProfile(value: unknown): AthleteProfile | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as AthleteProfile;
  if (typeof raw.name !== "string" || raw.name.length === 0) return null;
  return {
    ...raw,
    mode: raw.mode === "daily" ? "daily" : "race",
    raceDate: typeof raw.raceDate === "string" && raw.raceDate.length >= 10 ? raw.raceDate : null,
  };
}

function normalizePlan(value: unknown): TrainingPlan | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as TrainingPlan;
  if (!Array.isArray(raw.weeks)) return null;
  const days =
    Array.isArray(raw.daysAvailable) && raw.daysAvailable.length > 0
      ? raw.daysAvailable
      : [
          ...new Set(
            raw.weeks.flatMap((week) =>
              week.sessions
                .filter((session) => session.type !== "rest")
                .map((session) => session.dayOfWeek),
            ),
          ),
        ].sort((a, b) => a - b);
  return {
    ...raw,
    mode: raw.mode === "daily" ? "daily" : "race",
    raceDate:
      typeof raw.raceDate === "string" && raw.raceDate.length >= 10 ? raw.raceDate : null,
    daysAvailable: days,
  };
}

export function normalizeAppData(value: unknown): AppData {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return emptyData();
  }
  const parsed = value as Partial<AppData>;
  return {
    version: 1,
    profile: normalizeProfile(parsed.profile),
    connected: parsed.connected === true,
    activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    metrics: Array.isArray(parsed.metrics) ? parsed.metrics : [],
    plan: normalizePlan(parsed.plan),
    chat: Array.isArray(parsed.chat) ? parsed.chat : [],
    kv:
      parsed.kv && typeof parsed.kv === "object" && !Array.isArray(parsed.kv)
        ? parsed.kv
        : {},
  };
}

export function loadData(key: string = STORAGE_KEY): AppData {
  if (typeof window === "undefined") return emptyData();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return emptyData();
    return normalizeAppData(JSON.parse(raw));
  } catch {
    return emptyData();
  }
}

export function saveData(data: AppData, key: string = STORAGE_KEY): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Quota or private-mode failures should not crash the UI.
  }
}

export function clearStoredData(key: string = STORAGE_KEY): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(key);
}

/* ------------------------------------------------------------------ */
/* Metadata sinkronisasi cloud                                         */
/* ------------------------------------------------------------------ */

export interface SyncMeta {
  /** Ada perubahan lokal yang belum dikonfirmasi cloud. */
  pending: boolean;
  /** Kapan data lokal terakhir berubah (epoch ms). */
  localUpdatedAt: number;
  /** Kapan cloud terakhir menerima data (epoch ms); null bila belum pernah. */
  syncedAt: number | null;
}

const EMPTY_SYNC_META: SyncMeta = {
  pending: false,
  localUpdatedAt: 0,
  syncedAt: null,
};

export function syncMetaKey(storageKey: string): string {
  return `${storageKey}.meta`;
}

export function loadSyncMeta(storageKey: string): SyncMeta {
  if (typeof window === "undefined") return { ...EMPTY_SYNC_META };
  try {
    const raw = window.localStorage.getItem(syncMetaKey(storageKey));
    if (!raw) return { ...EMPTY_SYNC_META };
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    return {
      pending: parsed.pending === true,
      localUpdatedAt:
        typeof parsed.localUpdatedAt === "number" ? parsed.localUpdatedAt : 0,
      syncedAt: typeof parsed.syncedAt === "number" ? parsed.syncedAt : null,
    };
  } catch {
    return { ...EMPTY_SYNC_META };
  }
}

export function saveSyncMeta(storageKey: string, meta: SyncMeta): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(syncMetaKey(storageKey), JSON.stringify(meta));
  } catch {
    // Abaikan kegagalan kuota; data utama tetap tersimpan.
  }
}

/** Tandai ada perubahan lokal yang harus diunggah ke cloud. */
export function markSyncPending(storageKey: string): void {
  const meta = loadSyncMeta(storageKey);
  saveSyncMeta(storageKey, {
    ...meta,
    pending: true,
    localUpdatedAt: Date.now(),
  });
}

/** Tandai cloud sudah menerima data terbaru. */
export function markSynced(storageKey: string): void {
  const meta = loadSyncMeta(storageKey);
  saveSyncMeta(storageKey, {
    ...meta,
    pending: false,
    syncedAt: Date.now(),
  });
}

export function clearSyncMeta(storageKey: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(syncMetaKey(storageKey));
}

/**
 * Muat data milik viewer. Saat pengguna pertama kali masuk dengan akun,
 * data tamu yang sudah ada dipindahkan ke ruang akun tersebut agar tidak
 * hilang. Data tamu tidak dipakai lagi setelah dipindahkan.
 */
export function loadViewerData(userId: string | null): AppData {
  const key = dataStorageKey(userId);
  const scoped = loadData(key);
  if (!userId || scoped.profile) return scoped;

  const guest = loadData(STORAGE_KEY);
  if (guest.profile) {
    saveData(guest, key);
    clearStoredData(STORAGE_KEY);
    return guest;
  }
  return scoped;
}

export function mapStravaActivity(json: Record<string, unknown>): Activity {
  const distance = num(json.distance) ?? 0;
  const moving = num(json.moving_time) ?? 0;
  const rawDate = str(json.start_date_local) ?? str(json.start_date);
  let startDate = new Date().toISOString();
  if (rawDate) {
    const local = rawDate.endsWith("Z") ? rawDate.slice(0, -1) : rawDate;
    const parsed = new Date(local);
    if (!Number.isNaN(parsed.getTime())) startDate = parsed.toISOString();
  }
  const pace = moving > 0 && distance > 100 ? Math.round(moving / (distance / 1000)) : null;

  return {
    stravaId: num(json.id) ?? 0,
    startDate,
    type: str(json.type) ?? str(json.sport_type) ?? "Run",
    distanceM: distance,
    movingTimeS: moving,
    paceSecPerKm: pace,
    avgHr: num(json.average_heartrate),
    maxHr: num(json.max_heartrate),
    elevationM: num(json.total_elevation_gain),
    relativeEffort: num(json.relative_effort) ?? num(json.suffer_score),
    trimp: 0,
  };
}

export function mergeActivities(existing: Activity[], incoming: Activity[]): Activity[] {
  const map = new Map<number, Activity>();
  for (const activity of existing) map.set(activity.stravaId, activity);
  for (const activity of incoming) map.set(activity.stravaId, activity);
  return [...map.values()].sort(
    (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
  );
}

export function recomputeMetrics(activities: Activity[], through = new Date()): DailyMetric[] {
  return buildSeries({
    dailyLoad: groupDailyLoad(activities),
    through,
  });
}

export function recentBest(activities: Activity[]): { km: number; sec: number } | null {
  const cutoff = addDays(new Date(), -56);
  let best: { km: number; sec: number } | null = null;
  let bestEquivalent = Number.POSITIVE_INFINITY;

  for (const activity of activities) {
    if (!isRunActivity(activity)) continue;
    if (dayOf(new Date(activity.startDate)).getTime() < cutoff.getTime()) continue;
    const km = activity.distanceM / 1000;
    if (km < 3) continue;
    const pace = activity.paceSecPerKm;
    if (pace == null || pace <= 0) continue;
    const seconds = Math.round(km * pace);
    if (seconds <= 0) continue;
    const equivalent10k = riegel({ fromKm: km, fromSec: seconds, toKm: 10 });
    if (equivalent10k > 0 && equivalent10k < bestEquivalent) {
      bestEquivalent = equivalent10k;
      best = { km, sec: seconds };
    }
  }

  return best;
}

export function seedDemoData(profile: AthleteProfile): {
  activities: Activity[];
  metrics: DailyMetric[];
  lastSync: string;
} {
  const now = new Date();
  const today = dayOf(now);
  const activities: Activity[] = [];
  let id = 900000;

  for (let weeksAgo = 11; weeksAgo >= 0; weeksAgo -= 1) {
    const monday = addDays(mondayOf(today), -7 * weeksAgo);
    const baseKm = 5.5 + (11 - weeksAgo) * 0.45;
    const pattern: Array<[number, number, number]> = [
      [2, baseKm, 372],
      [4, baseKm * 0.8, 322],
      [6, baseKm, 366],
      [7, baseKm * 1.7, 388],
    ];

    for (const [weekday, km, paceBase] of pattern) {
      const day = addDays(monday, weekday - 1);
      if (day.getTime() > today.getTime()) continue;
      const pace = paceBase + weeksAgo * 2;
      const seconds = Math.round(km * pace);
      const avgHr = weekday === 4 ? 168 : 150;
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 6, 0, 0);
      activities.push({
        stravaId: id,
        startDate: start.toISOString(),
        type: "Run",
        distanceM: km * 1000,
        movingTimeS: seconds,
        paceSecPerKm: pace,
        avgHr,
        maxHr: avgHr + 14,
        elevationM: 20,
        relativeEffort: null,
        trimp: 0,
      });
      id += 1;
    }
  }

  const loaded = withTrimp(activities, {
    maxHr: effectiveMaxHr(profile),
    restingHr: effectiveRestingHr(profile),
    sex: profile.sex,
  });

  return {
    activities: loaded.sort(
      (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
    ),
    metrics: recomputeMetrics(loaded, today),
    lastSync: now.toISOString(),
  };
}

function weeksFromPayload(
  id: string,
  payload: PlanPayload,
  start: Date,
  startWeekIndex: number,
): PlanWeek[] {
  return payload.weeks.map((week) => {
    const offset = week.weekIndex - startWeekIndex;
    const sessions: TrainingSession[] = week.sessions.map((spec) => ({
      ...spec,
      id: `${id}_w${week.weekIndex}_d${spec.dayOfWeek}`,
      planId: id,
      date: isoDate(addDays(start, 7 * offset + (spec.dayOfWeek - 1))),
      status: "pending",
      rpe: null,
      pain: null,
      notes: null,
    }));
    sessions.sort((a, b) => a.date.localeCompare(b.date));
    return {
      weekIndex: week.weekIndex,
      phase: week.phase,
      targetVolumeKm: week.targetVolumeKm,
      focus: week.focus,
      sessions,
    };
  });
}

function mapPayloadToPlan(
  id: string,
  payload: PlanPayload,
  request: PlanRequest,
  modelUsed: string | null,
  fallback: boolean,
): TrainingPlan {
  const start = mondayOf(parseIsoDate(request.startDate));
  const firstWeekIndex = payload.weeks[0]?.weekIndex ?? 1;
  const weeks = weeksFromPayload(id, payload, start, firstWeekIndex);
  const daysAvailable = [...new Set(request.daysAvailable)]
    .filter((day) => day >= 1 && day <= 7)
    .sort((a, b) => a - b);

  return {
    id,
    mode: request.mode,
    goal: request.goal,
    raceDate: request.raceDate,
    startDate: isoDate(start),
    targetTimeSec: request.targetTimeSec ?? null,
    goalPaceSecPerKm: goalPaceFor(request),
    daysAvailable: daysAvailable.length > 0 ? daysAvailable : [2, 4, 6],
    engineVersion: request.mode === "daily" ? DAILY_ENGINE_VERSION : "rules-1.0.0",
    modelUsed,
    isFallback: fallback,
    summary: payload.summary,
    warnings: payload.warnings,
    weeks,
    createdAt: new Date().toISOString(),
    isActive: true,
  };
}

export async function generatePlan(
  profile: AthleteProfile,
  data: AppData,
  useAi: boolean,
): Promise<PlanGenerationResult> {
  const cutoff = addDays(new Date(), -84);
  const recentActivities = data.activities.filter(
    (activity) => new Date(activity.startDate).getTime() >= cutoff.getTime(),
  );
  const latest = latestMetric(data.metrics);
  const weekly = weeklyVolumes(recentActivities, { weeks: 4 });
  const recent = weekly.length >= 3 ? weekly.slice(weekly.length - 3) : weekly;
  const recentWeeklyKm =
    recent.length === 0 ? 0 : recent.reduce((a, b) => a + b, 0) / recent.length;
  const best = recentBest(data.activities);

  const request: PlanRequest = {
    mode: profile.mode,
    startDate: isoDate(
      mondayOf(profile.mode === "daily" ? new Date() : addDays(new Date(), 1)),
    ),
    raceDate: profile.mode === "race" ? profile.raceDate : null,
    goal: profile.goal,
    daysAvailable: profile.daysAvailable,
    sessionsPerWeek: sessionsPerWeek(profile),
    recentWeeklyKm,
    acwr: latest?.acwr ?? 0,
    targetTimeSec: profile.targetTimeSec ?? null,
    recentBestDistanceKm: best?.km ?? null,
    recentBestTimeSec: best?.sec ?? null,
    hasInjuryHistory: hasInjuryNotes(profile),
  };

  const isDaily = profile.mode === "daily";
  const draft = isDaily
    ? buildDailyPlan(request, {
        weeks: DAILY_BLOCK_WEEKS,
        startWeekIndex: 1,
        goalPace: goalPaceFor(request),
      })
    : buildPlan(request);
  const draftViolations = isDaily ? [] : validatePlan(draft, request);

  let payload = draft;
  let modelUsed: string | null = null;
  let fallback = true;
  let aiError: string | null = null;

  if (useAi && !isDaily) {
    try {
      const response = await api.generatePlan({
        key: profile.backendKey,
        model: normalizeAiModelId(data.kv.aiModel),
        profile: profileToAiJson(profile, best ? { distanceKm: best.km, timeSec: best.sec } : null),
        load: {
          weeklyVolumeKm: weekly,
          ctl: latest?.ctl ?? 0,
          atl: latest?.atl ?? 0,
          acwr: latest?.acwr ?? 0,
          avgWeeklySessions: averageWeeklySessions(data.activities),
          last14dLoad: lastDaysLoad(data.activities),
        },
        recentActivities: data.activities.slice(0, 10).map(activityToAiJson),
        draft,
      });

      const violations = validatePlan(response.plan, request);
      if (violations.length === 0 && !response.fallback) {
        payload = response.plan;
        modelUsed = response.modelUsed ?? null;
        fallback = false;
      } else if (violations.length > 0) {
        aiError = `Rencana AI melanggar ${violations.length} aturan (${violations[0].code}). Draft rule-based dipakai.`;
      } else {
        aiError = "Backend mengembalikan draft rule-based.";
      }
    } catch (error) {
      if (error instanceof ApiError) {
        aiError = error.message;
      } else {
        aiError = "Gagal menghubungi layanan AI.";
      }
    }
  }

  const planId = `plan_${Date.now()}`;
  const plan = mapPayloadToPlan(planId, payload, request, modelUsed, fallback);

  return {
    plan,
    usedAi: !fallback && modelUsed != null,
    aiError,
    ruleViolations: draftViolations,
  };
}

export function extendDailyPlan(plan: TrainingPlan): TrainingPlan {
  if (plan.mode !== "daily") return plan;
  const lastWeek = plan.weeks[plan.weeks.length - 1];
  if (!lastWeek) return plan;

  const planStart = mondayOf(parseIsoDate(plan.startDate));
  const nextStart = addDays(planStart, 7 * lastWeek.weekIndex);
  const baseline = lastWorkingVolume(plan);
  const request: PlanRequest = {
    mode: "daily",
    startDate: isoDate(nextStart),
    raceDate: null,
    goal: plan.goal,
    daysAvailable: plan.daysAvailable.length > 0 ? plan.daysAvailable : [2, 4, 6],
    sessionsPerWeek: plan.daysAvailable.length,
    recentWeeklyKm: baseline,
    acwr: 0,
    targetTimeSec: plan.targetTimeSec ?? null,
    hasInjuryHistory: false,
  };

  const payload = buildDailyPlan(request, {
    weeks: DAILY_EXTEND_WEEKS,
    startWeekIndex: lastWeek.weekIndex + 1,
    goalPace: plan.goalPaceSecPerKm ?? goalPaceFor(request),
    baselineKm: baseline,
  });
  const weeks = weeksFromPayload(plan.id, payload, nextStart, lastWeek.weekIndex + 1);
  const allWeeks = [...plan.weeks, ...weeks];
  const volumes = allWeeks.map((week) => week.targetVolumeKm);
  const firstVolume = allWeeks[0]?.targetVolumeKm ?? 0;
  const peakVolume = Math.max(...volumes);
  const summary = plan.summary
    .replace(/Jadwal harian \d+ minggu/, `Jadwal harian ${allWeeks.length} minggu`)
    .replace(
      /volume [\d.,]+ km sampai [\d.,]+ km/,
      `volume ${Math.round(firstVolume)} km sampai ${Math.round(peakVolume)} km`,
    );

  return {
    ...plan,
    summary,
    weeks: allWeeks,
    warnings: [...plan.warnings, ...payload.warnings].slice(-12),
  };
}

export function chatContext(
  profile: AthleteProfile,
  plan: TrainingPlan | null,
  data: AppData,
): Record<string, unknown> {
  const latest = latestMetric(data.metrics);
  const today = isoDate(new Date());
  const currentWeek =
    plan?.weeks.find((week) =>
      week.sessions.some((session) => session.date === today),
    ) ?? null;

  return {
    profile: {
      mode: profile.mode,
      goalDistance: profile.goal,
      raceDate: profile.raceDate,
      daysAvailable: profile.daysAvailable,
    },
    load: {
      ctl: latest?.ctl ?? 0,
      atl: latest?.atl ?? 0,
      acwr: latest?.acwr ?? 0,
      form: latest ? latest.ctl - latest.atl : 0,
    },
    currentWeek: currentWeek
      ? {
          weekIndex: currentWeek.weekIndex,
          phase: currentWeek.phase,
          targetVolumeKm: currentWeek.targetVolumeKm,
        }
      : null,
    last14d: data.activities.slice(0, 14).map(activityToAiJson),
  };
}

export function newChatMessage(role: "user" | "assistant", content: string): ChatMessage {
  return {
    id: `msg_${Date.now()}_${Math.random().toString(16).slice(2, 8)}_${role === "user" ? "u" : "a"}`,
    role,
    content,
    createdAt: new Date().toISOString(),
  };
}

export function planStats(plan: TrainingPlan | null): {
  totalDistanceKm: number;
  sessionCount: number;
  completedCount: number;
  raceInDays: number;
} {
  if (!plan) {
    return { totalDistanceKm: 0, sessionCount: 0, completedCount: 0, raceInDays: 0 };
  }
  const sessions = plan.weeks.flatMap((week) => week.sessions);
  return {
    totalDistanceKm: roundTo(
      sessions.reduce((sum, session) => sum + (session.distanceKm ?? 0), 0),
      1,
    ),
    sessionCount: sessions.filter((session) => session.type !== "rest").length,
    completedCount: sessions.filter((session) => session.status === "completed").length,
    raceInDays: plan.raceDate ? daysBetween(new Date(), plan.raceDate) : 0,
  };
}
