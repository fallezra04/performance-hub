"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Save, TriangleAlert, Zap } from "lucide-react";
import { ActivitiesView } from "./activities";
import { CoachView } from "./coach";
import { Connect } from "./connect";
import { Onboarding } from "./onboarding";
import { PlanView } from "./plan-view";
import { SessionView } from "./session-view";
import { SettingsView, type SettingsViewHandle } from "./settings";
import { AppShell, type View } from "./shell";
import { TodayView } from "./today";
import { Button, Card, Skeleton, Toast, type Tone } from "./ui";
import { aiModelLabel, normalizeAiModelId } from "@/lib/ai-models";
import { api, ApiError } from "@/lib/api-client";
import {
  chatContext,
  clearStoredData,
  clearSyncMeta,
  dataStorageKey,
  emptyData,
  extendDailyPlan,
  generatePlan,
  loadData,
  loadSyncMeta,
  loadViewerData,
  mapStravaActivity,
  markSynced,
  markSyncPending,
  mergeActivities,
  newChatMessage,
  recomputeMetrics,
  saveData,
  seedDemoData,
} from "@/lib/data";
import {
  cloudAvailable,
  deleteCloudData,
  fetchCloudData,
  friendlyCloudError,
  saveCloudData,
  type CloudState,
} from "@/lib/cloud";
import type { Viewer } from "@/lib/auth";
import { withTrimp } from "@/lib/engines/load";
import { editSession } from "@/lib/plan-edit";
import { effectiveMaxHr, effectiveRestingHr } from "@/lib/profile";
import { findSession, markSession } from "@/lib/plan-utils";
import type {
  AppData,
  AthleteProfile,
  SessionStatus,
  SessionType,
} from "@/lib/types";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan.";
}

export function PerformanceHub({ viewer }: { viewer: Viewer }) {
  const storageKey = dataStorageKey(viewer.userId);
  const cloudEnabled = viewer.userId != null && cloudAvailable();
  const [data, setData] = useState<AppData | null>(null);
  const [view, setView] = useState<View>("today");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [savingSession, setSavingSession] = useState(false);
  const [checking, setChecking] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [coachBusy, setCoachBusy] = useState(false);
  const [health, setHealth] = useState<boolean | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);
  const [pendingView, setPendingView] = useState<View | null>(null);
  const [cloudState, setCloudState] = useState<CloudState>(
    cloudEnabled ? "loading" : "local",
  );
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastCloudSync, setLastCloudSync] = useState<number | null>(null);

  const dataRef = useRef<AppData | null>(null);
  const settingsRef = useRef<SettingsViewHandle>(null);
  const toastTimer = useRef<number | null>(null);
  const oauthHandled = useRef(false);
  const firstSnapshot = useRef(true);
  const adoptRemote = useRef(false);
  const suppressNextSave = useRef(false);
  const initialLocal = useRef<AppData | null>(null);
  const cloudTimer = useRef<number | null>(null);
  const cloudChain = useRef<Promise<void>>(Promise.resolve());

  /** Jalankan operasi cloud berurutan agar tulisan tidak saling menimpa. */
  const queueCloud = useCallback(
    (task: () => Promise<void>): Promise<void> => {
      cloudChain.current = cloudChain.current.then(task, task);
      return cloudChain.current;
    },
    [],
  );

  /**
   * Unggah snapshot terbaru ke cloud. Dipakai autosave dan sinkron manual.
   * Setiap tugas membaca snapshot saat gilirannya tiba, jadi versi lama tidak
   * pernah menimpa versi baru.
   */
  const pushCloud = useCallback(
    async (userId: string | null): Promise<boolean> => {
      if (!userId) return false;
      let ok = false;
      await queueCloud(async () => {
        const snapshot = dataRef.current;
        if (!snapshot) return;

        setCloudState("saving");
        try {
          await saveCloudData(userId, snapshot);
          setCloudError(null);
          setLastCloudSync(Date.now());
          // Bila ada perubahan yang lebih baru, biarkan status tetap menunggu
          // sampai perubahan itu ikut terunggah.
          if (dataRef.current === snapshot) {
            markSynced(storageKey);
            setCloudState("saved");
          }
          ok = true;
        } catch (error) {
          setCloudState("error");
          setCloudError(friendlyCloudError(error));
        }
      });
      return ok;
    },
    [queueCloud, storageKey],
  );

  useEffect(() => {
    const local = loadViewerData(viewer.userId);
    dataRef.current = local;
    initialLocal.current = local;
    firstSnapshot.current = true;
    adoptRemote.current = false;
    suppressNextSave.current = false;
    setData(local);
    setCloudState(cloudEnabled ? "loading" : "local");
    setCloudError(null);
    setLastCloudSync(loadSyncMeta(storageKey).syncedAt);

    return () => {
      if (cloudTimer.current) window.clearTimeout(cloudTimer.current);
      cloudTimer.current = null;
    };
  }, [viewer.userId, cloudEnabled]);

  useEffect(() => {
    dataRef.current = data;
    if (!data) return;
    saveData(data, storageKey);

    const first = firstSnapshot.current;
    firstSnapshot.current = false;
    if (first) return;

    if (adoptRemote.current) {
      adoptRemote.current = false;
      return;
    }
    if (suppressNextSave.current) {
      suppressNextSave.current = false;
      return;
    }
    if (!cloudEnabled) return;

    markSyncPending(storageKey);
    setCloudState("saving");
    setCloudError(null);
    if (cloudTimer.current) window.clearTimeout(cloudTimer.current);
    const userId = viewer.userId;
    cloudTimer.current = window.setTimeout(() => {
      cloudTimer.current = null;
      void pushCloud(userId);
    }, 800);
  }, [data, storageKey, cloudEnabled, viewer.userId, pushCloud]);

  // Muat data cloud sekali per akun. Bila cloud kosong atau perangkat ini
  // punya perubahan yang belum terunggah, data lokal yang dipakai.
  useEffect(() => {
    if (!viewer.userId || !cloudEnabled) return;
    const userId = viewer.userId;
    let cancelled = false;

    void (async () => {
      setCloudState("loading");
      setCloudError(null);
      try {
        const remote = await fetchCloudData(userId);
        if (cancelled) return;

        const meta = loadSyncMeta(storageKey);
        const local = dataRef.current;
        const changedDuringLoad =
          local != null &&
          initialLocal.current != null &&
          local !== initialLocal.current;

        if ((meta.pending || changedDuringLoad) && local?.profile) {
          await pushCloud(userId);
          return;
        }

        if (remote) {
          adoptRemote.current = true;
          initialLocal.current = remote.data;
          setData(remote.data);
          saveData(remote.data, storageKey);
          markSynced(storageKey);
          setCloudState("saved");
          setCloudError(null);
          setLastCloudSync(Date.now());
          return;
        }

        if (local?.profile) {
          await pushCloud(userId);
          return;
        }

        setCloudState("saved");
      } catch (error) {
        if (cancelled) return;
        setCloudState("error");
        setCloudError(friendlyCloudError(error));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [viewer.userId, cloudEnabled, storageKey, pushCloud]);

  // Coba unggah lagi otomatis ketika koneksi kembali.
  useEffect(() => {
    if (!cloudEnabled || !viewer.userId) return;
    const userId = viewer.userId;
    const onOnline = () => {
      if (!dataRef.current?.profile) return;
      if (!loadSyncMeta(storageKey).pending) return;
      void pushCloud(userId);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [cloudEnabled, viewer.userId, storageKey, pushCloud]);

  const showToast = useCallback((message: string, tone: Tone = "muted") => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  /**
   * Sinkronkan sekarang: unggah perubahan lokal yang tertunda, atau muat
   * data terbaru dari cloud bila perangkat ini sudah bersih.
   */
  const syncCloudNow = useCallback(async () => {
    if (!cloudEnabled || !viewer.userId) {
      showToast("Masuk atau daftar akun untuk memakai sinkronisasi cloud.", "warn");
      return;
    }
    const userId = viewer.userId;
    const meta = loadSyncMeta(storageKey);
    setCloudState("loading");
    setCloudError(null);

    try {
      if (meta.pending && dataRef.current?.profile) {
        const ok = await pushCloud(userId);
        showToast(
          ok
            ? "Data lokal diunggah ke cloud."
            : "Gagal mengunggah ke cloud. Data tetap aman di perangkat ini.",
          ok ? "ok" : "danger",
        );
        return;
      }

      const remote = await fetchCloudData(userId);
      if (remote) {
        adoptRemote.current = true;
        initialLocal.current = remote.data;
        setData(remote.data);
        saveData(remote.data, storageKey);
        markSynced(storageKey);
        setCloudState("saved");
        setLastCloudSync(Date.now());
        showToast("Data terbaru dimuat dari cloud.", "ok");
        return;
      }

      if (dataRef.current?.profile) {
        const ok = await pushCloud(userId);
        showToast(
          ok
            ? "Data lokal diunggah ke cloud."
            : "Gagal mengunggah ke cloud. Data tetap aman di perangkat ini.",
          ok ? "ok" : "danger",
        );
        return;
      }

      setCloudState("saved");
      showToast("Cloud masih kosong.", "muted");
    } catch (error) {
      const message = friendlyCloudError(error);
      setCloudState("error");
      setCloudError(message);
      showToast(message, "danger");
    }
  }, [cloudEnabled, viewer.userId, storageKey, pushCloud, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.health().then((ok) => {
      if (!cancelled) setHealth(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const syncActivities = useCallback(
    async (base?: AppData) => {
      const source = base ?? dataRef.current;
      if (!source?.profile) return;
      const profile = source.profile;
      setSyncing(true);
      try {
        const after = source.kv.lastSync
          ? new Date(source.kv.lastSync)
          : new Date(Date.now() - 84 * 86_400_000);
        const raw = await api.fetchActivities(profile.backendKey, after.toISOString());
        const incoming = raw.map(mapStravaActivity);
        const merged = mergeActivities(source.activities, incoming);
        const loaded = withTrimp(merged, {
          maxHr: effectiveMaxHr(profile),
          restingHr: effectiveRestingHr(profile),
          sex: profile.sex,
        });
        const next: AppData = {
          ...source,
          activities: loaded,
          metrics: recomputeMetrics(loaded),
          connected: true,
          kv: { ...source.kv, lastSync: new Date().toISOString() },
        };
        setData(next);
        showToast(
          incoming.length > 0
            ? `${incoming.length} aktivitas baru ditarik dari Strava.`
            : "Tidak ada aktivitas baru.",
          incoming.length > 0 ? "ok" : "muted",
        );
      } catch (error) {
        showToast(errorMessage(error), "danger");
      } finally {
        setSyncing(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (typeof window === "undefined" || oauthHandled.current) return;
    const params = new URLSearchParams(window.location.search);
    const status = params.get("strava");
    if (!status) return;
    oauthHandled.current = true;

    const message = params.get("message");
    window.history.replaceState({}, "", window.location.pathname);

    if (status === "error") {
      showToast(message ?? "Koneksi Strava gagal.", "danger");
      return;
    }

    const current = loadData(storageKey);
    if (!current.profile) return;

    const run = async () => {
      setChecking(true);
      try {
        const result = await api.stravaStatus(current.profile!.backendKey);
        if (!result.connected) {
          showToast("Strava belum mengonfirmasi koneksi. Coba cek status lagi.", "warn");
          return;
        }
        const connectedData: AppData = { ...current, connected: true };
        setData(connectedData);
        setView("today");
        await syncActivities(connectedData);
      } catch (error) {
        showToast(errorMessage(error), "danger");
      } finally {
        setChecking(false);
      }
    };

    void run();
  }, [showToast, syncActivities]);

  function handleProfileCreated(profile: AthleteProfile) {
    const source = dataRef.current ?? emptyData();
    setData({ ...source, profile });
    showToast(`Profil ${profile.name} dibuat. Hubungkan Strava atau pakai data demo.`, "ok");
  }

  function handleSaveProfile(profile: AthleteProfile, model: string) {
    const source = dataRef.current ?? emptyData();
    const nextModel = normalizeAiModelId(model);
    const modelChanged = nextModel !== normalizeAiModelId(source.kv.aiModel);
    setData({
      ...source,
      profile,
      kv: { ...source.kv, aiModel: nextModel },
    });
    showToast(
      modelChanged
        ? `Perubahan disimpan. Model AI: ${aiModelLabel(nextModel)}.`
        : "Perubahan disimpan.",
      "ok",
    );
  }

  function handleSelectModel(id: string) {
    const source = dataRef.current;
    if (!source) return;
    const next = normalizeAiModelId(id);
    if (next === normalizeAiModelId(source.kv.aiModel)) return;
    setData({ ...source, kv: { ...source.kv, aiModel: next } });
    showToast(`Model AI aktif: ${aiModelLabel(next)}.`, "ok");
  }

  function handleCheckStatus() {
    const source = dataRef.current;
    if (!source?.profile) return;
    const profile = source.profile;
    setChecking(true);
    void (async () => {
      try {
        const result = await api.stravaStatus(profile.backendKey);
        if (!result.connected) {
          showToast(
            "Belum terhubung. Selesaikan izin di Strava, lalu cek lagi.",
            "warn",
          );
          return;
        }
        const connectedData: AppData = { ...source, connected: true };
        setData(connectedData);
        await syncActivities(connectedData);
      } catch (error) {
        showToast(errorMessage(error), "danger");
      } finally {
        setChecking(false);
      }
    })();
  }

  function handleUseDemo() {
    const source = dataRef.current;
    if (!source?.profile) return;
    setDemoLoading(true);
    try {
      const seeded = seedDemoData(source.profile);
      const next: AppData = {
        ...source,
        activities: seeded.activities,
        metrics: seeded.metrics,
        connected: true,
        kv: { ...source.kv, lastSync: seeded.lastSync, demo: "1" },
      };
      setData(next);
      setView("today");
      setSessionId(null);
      showToast("Mode demo aktif: 12 minggu data lari sintetis dimuat.", "ok");
    } catch (error) {
      showToast(errorMessage(error), "danger");
    } finally {
      setDemoLoading(false);
    }
  }

  function handleGenerate(useAi: boolean) {
    const source = dataRef.current;
    if (!source?.profile) return;
    setGenerating(true);
    void (async () => {
      try {
        const result = await generatePlan(source.profile!, source, useAi);
        setData({ ...source, plan: result.plan });
        setSessionId(null);
        setView("plan");
        if (result.usedAi) {
          showToast(
            `Rencana dibuat dengan ${result.plan.modelUsed ?? "Gemini"}.`,
            "ok",
          );
        } else if (result.aiError) {
          showToast(`Rencana rule-based dipakai. ${result.aiError}`, "warn");
        } else {
          showToast("Rencana rule-based dibuat dan lolos validasi.", "ok");
        }
      } catch (error) {
        showToast(`Gagal membuat rencana: ${errorMessage(error)}`, "danger");
      } finally {
        setGenerating(false);
      }
    })();
  }

  function handleMark(
    status: SessionStatus,
    rpe: number,
    pain: number,
    notes: string | null,
  ) {
    const source = dataRef.current;
    if (!source?.plan || !sessionId) return;
    setSavingSession(true);
    try {
      const next: AppData = {
        ...source,
        plan: markSession(source.plan, sessionId, { status, rpe, pain, notes }),
      };
      setData(next);
      showToast(
        status === "completed" ? "Sesi ditandai selesai." : "Sesi ditandai lewat.",
        status === "completed" ? "ok" : "muted",
      );
    } finally {
      setSavingSession(false);
    }
  }

  function handleEditSession(
    sessionId: string,
    patch: { type: SessionType; distanceKm?: number | null },
    applyToFuture: boolean,
  ) {
    const source = dataRef.current;
    if (!source?.plan) return;
    const next = editSession(source.plan, sessionId, patch, { applyToFuture });
    setData({ ...source, plan: next });
    showToast(
      applyToFuture
        ? "Sesi diubah dan pola diterapkan ke minggu berikutnya."
        : "Sesi diubah.",
      "ok",
    );
  }

  function handleExtendPlan() {
    const source = dataRef.current;
    if (!source?.plan || source.plan.mode !== "daily") return;
    setData({ ...source, plan: extendDailyPlan(source.plan) });
    showToast("Jadwal ditambah 4 minggu.", "ok");
  }

  function handleSend(text: string) {
    const source = dataRef.current;
    if (!source?.profile) return;
    const profile = source.profile;
    const userMessage = newChatMessage("user", text);
    const withUser: AppData = { ...source, chat: [...source.chat, userMessage] };
    setData(withUser);
    setCoachBusy(true);

    void (async () => {
      try {
        const reply = await api.chat({
          key: profile.backendKey,
          model: normalizeAiModelId(source.kv.aiModel),
          messages: withUser.chat.slice(-20),
          context: chatContext(profile, source.plan, withUser),
        });
        const assistant = newChatMessage("assistant", reply);
        setData((previous) =>
          previous ? { ...previous, chat: [...previous.chat, assistant] } : previous,
        );
      } catch (error) {
        const message = errorMessage(error);
        showToast(message, "danger");
        const assistant = newChatMessage(
          "assistant",
          `Maaf, coach sedang tidak bisa dihubungi. ${message}\n\nSementara itu ikuti sesi ringan, cukupkan tidur, dan hentikan latihan bila nyeri di atas 3/10.`,
        );
        setData((previous) =>
          previous ? { ...previous, chat: [...previous.chat, assistant] } : previous,
        );
      } finally {
        setCoachBusy(false);
      }
    })();
  }

  function handleDisconnect() {
    const source = dataRef.current;
    if (!source?.profile) return;
    void (async () => {
      try {
        await api.disconnect(source.profile!.backendKey);
      } catch {
        // The local state is cleared even when Strava deauthorize fails.
      }
      setData({ ...source, connected: false });
      showToast("Koneksi Strava diputuskan.", "muted");
    })();
  }

  function handleReset() {
    clearStoredData(storageKey);
    clearSyncMeta(storageKey);
    suppressNextSave.current = true;
    firstSnapshot.current = false;
    const fresh = emptyData();
    dataRef.current = fresh;
    setData(fresh);
    setView("today");
    setSessionId(null);

    if (!cloudEnabled || !viewer.userId) {
      showToast("Semua data lokal dihapus.", "muted");
      return;
    }

    if (cloudTimer.current) {
      window.clearTimeout(cloudTimer.current);
      cloudTimer.current = null;
    }

    const userId = viewer.userId;
    void queueCloud(async () => {
      try {
        await deleteCloudData(userId);
        markSynced(storageKey);
        setCloudState("saved");
        setCloudError(null);
        setLastCloudSync(Date.now());
        showToast("Semua data lokal dan cloud dihapus.", "muted");
      } catch (error) {
        const message = friendlyCloudError(error);
        setCloudState("error");
        setCloudError(message);
        showToast(`Data lokal dihapus, cloud gagal: ${message}`, "danger");
      }
    });
  }

  function goTo(next: View) {
    setView(next);
    setSessionId(null);
    setPendingView(null);
  }

  function handleNavigate(next: View) {
    if (next === view) return;
    if (view === "settings" && settingsRef.current?.isDirty()) {
      setPendingView(next);
      return;
    }
    goTo(next);
  }

  function saveSettingsAndLeave() {
    const handle = settingsRef.current;
    if (handle && !handle.save()) {
      setPendingView(null);
      return;
    }
    if (pendingView) goTo(pendingView);
    else setPendingView(null);
  }

  function discardSettingsAndLeave() {
    settingsRef.current?.discard();
    if (pendingView) goTo(pendingView);
    else setPendingView(null);
  }

  if (data == null) {
    return (
      <div className="min-h-screen bg-bg">
        <div className="mx-auto w-full max-w-3xl space-y-4 px-5 py-12">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-volt text-on-volt">
              <Zap className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold text-text">Performance Hub</span>
          </div>
          <Skeleton className="h-32" />
          <Skeleton className="h-20" />
          <Skeleton className="h-52" />
        </div>
      </div>
    );
  }

  if (!data.profile) {
    return <Onboarding onComplete={handleProfileCreated} />;
  }

  if (!data.connected) {
    return (
      <>
        <Connect
          profile={data.profile}
          health={health}
          checking={checking}
          demoLoading={demoLoading}
          onConnect={() => {
            window.location.href = api.authorizeUrl(data.profile!.backendKey);
          }}
          onCheckStatus={handleCheckStatus}
          onUseDemo={handleUseDemo}
        />
        {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
      </>
    );
  }

  const session = findSession(data.plan, sessionId);
  const aiModel = normalizeAiModelId(data.kv.aiModel);
  const latest =
    data.metrics.length > 0 ? data.metrics[data.metrics.length - 1] : null;
  const raceInDays =
    data.profile.raceDate != null
      ? Math.round(
          (new Date(`${data.profile.raceDate}T00:00:00`).getTime() - Date.now()) /
            86_400_000,
        )
      : null;

  return (
    <>
      <AppShell
        view={view}
        onNavigate={handleNavigate}
        profile={data.profile}
        viewer={viewer}
        connected={data.connected}
        raceInDays={raceInDays}
        syncing={syncing}
        cloudState={cloudState}
        onSync={() => void syncActivities()}
      >
        {session ? (
          <SessionView
            session={session}
            saving={savingSession}
            onBack={() => setSessionId(null)}
            onMark={handleMark}
          />
        ) : view === "today" ? (
          <TodayView
            profile={data.profile}
            plan={data.plan}
            metrics={data.metrics}
            activities={data.activities}
            syncing={syncing}
            onSync={() => void syncActivities()}
            onOpenSession={(id) => setSessionId(id)}
            onOpenPlan={() => setView("plan")}
          />
        ) : view === "plan" ? (
          <PlanView
            plan={data.plan}
            mode={data.profile.mode}
            model={aiModel}
            generating={generating}
            onGenerate={handleGenerate}
            onOpenSession={(id) => setSessionId(id)}
            onEditSession={handleEditSession}
            onExtend={handleExtendPlan}
          />
        ) : view === "activities" ? (
          <ActivitiesView
            activities={data.activities}
            syncing={syncing}
            onSync={() => void syncActivities()}
          />
        ) : view === "coach" ? (
          <CoachView
            profile={data.profile}
            plan={data.plan}
            latest={latest}
            busy={coachBusy}
            messages={data.chat}
            model={aiModel}
            onModelChange={handleSelectModel}
            onSend={handleSend}
          />
        ) : (
          <SettingsView
            ref={settingsRef}
            profile={data.profile}
            viewer={viewer}
            connected={data.connected}
            health={health}
            syncing={syncing}
            model={aiModel}
            cloudEnabled={cloudEnabled}
            cloudState={cloudState}
            cloudError={cloudError}
            lastCloudSync={lastCloudSync}
            onCloudSync={() => void syncCloudNow()}
            onSync={() => void syncActivities()}
            onSave={handleSaveProfile}
            onReconnect={() => {
              window.location.href = api.authorizeUrl(data.profile!.backendKey);
            }}
            onDisconnect={handleDisconnect}
            onUseDemo={handleUseDemo}
            onReset={handleReset}
          />
        )}
      </AppShell>

      {pendingView ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center">
          <Card className="w-full max-w-md space-y-4 p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warn/15">
                <TriangleAlert className="h-4 w-4 text-warn" />
              </span>
              <div>
                <p className="text-sm font-semibold text-text">
                  Simpan perubahan dulu?
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Ada perubahan di Pengaturan yang belum disimpan. Kalau kamu
                  pindah tab sekarang, perubahan itu akan hilang.
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                label="Tetap di sini"
                variant="ghost"
                onClick={() => setPendingView(null)}
                className="h-9 text-xs"
              />
              <Button
                label="Buang perubahan"
                variant="secondary"
                onClick={discardSettingsAndLeave}
                className="h-9 text-xs"
              />
              <Button
                label="Simpan & lanjut"
                icon={<Save className="h-4 w-4" />}
                onClick={saveSettingsAndLeave}
                className="h-9 text-xs"
              />
            </div>
          </Card>
        </div>
      ) : null}

      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </>
  );
}
