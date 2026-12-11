"use client";

import { useMemo, useState } from "react";
import { Bike, Footprints, RefreshCw, Route } from "lucide-react";
import { VolumeBars } from "./charts";
import {
  Button,
  Card,
  cn,
  EmptyState,
  MetricCard,
  SectionHeader,
  Spinner,
} from "./ui";
import { addDays, formatDateShort, formatPacePerKm, mondayOf, roundTo } from "@/lib/format";
import { isRunActivity, weeklyVolumes } from "@/lib/engines/load";
import type { Activity } from "@/lib/types";

function formatMoving(seconds: number): string {
  if (seconds <= 0) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function typeLabel(type: string): string {
  switch (type) {
    case "Run":
      return "Lari";
    case "TrailRun":
      return "Trail run";
    case "VirtualRun":
      return "Virtual run";
    case "Ride":
      return "Sepeda";
    case "Walk":
      return "Jalan";
    case "Swim":
      return "Renang";
    default:
      return type || "Aktivitas";
  }
}

export function ActivitiesView({
  activities,
  syncing,
  onSync,
}: {
  activities: Activity[];
  syncing: boolean;
  onSync: () => void;
}) {
  const [runsOnly, setRunsOnly] = useState(true);
  const filtered = useMemo(
    () =>
      activities
        .filter((activity) => (runsOnly ? isRunActivity(activity) : true))
        .sort(
          (a, b) =>
            new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
        ),
    [activities, runsOnly],
  );

  const runs = activities.filter((activity) => isRunActivity(activity));
  const totalKm = roundTo(
    runs.reduce((sum, activity) => sum + activity.distanceM / 1000, 0),
    1,
  );
  const totalMoving = runs.reduce((sum, activity) => sum + activity.movingTimeS, 0);
  const avgPace = totalKm > 0 ? Math.round(totalMoving / totalKm) : null;
  const longest = runs.reduce(
    (value, activity) => Math.max(value, activity.distanceM / 1000),
    0,
  );

  const weekly = useMemo(() => weeklyVolumes(activities, { weeks: 8 }), [activities]);
  const labels = useMemo(() => {
    const reference = mondayOf(new Date());
    return weekly.map((_, index) => {
      const start = addDays(reference, -7 * (weekly.length - index));
      return `${start.getDate()}/${start.getMonth() + 1}`;
    });
  }, [weekly]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            Aktivitas
          </h1>
          <p className="mt-1 text-sm text-muted">
            {runs.length} lari · {totalKm.toFixed(1)} km tersimpan di browser ini.
          </p>
        </div>
        <Button
          label={syncing ? "Menyinkronkan" : "Sinkronkan"}
          variant="secondary"
          icon={syncing ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
          busy={syncing}
          onClick={onSync}
          className="h-10"
        />
      </header>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <MetricCard label="Total lari" value={String(runs.length)} footnote="tersimpan" />
        <MetricCard label="Total jarak" value={totalKm.toFixed(1)} unit="km" tone="volt" />
        <MetricCard
          label="Pace rata-rata"
          value={avgPace != null ? formatPacePerKm(avgPace).replace("/km", "") : "—"}
          unit="/km"
          tone="cyan"
        />
        <MetricCard
          label="Terjauh"
          value={longest > 0 ? longest.toFixed(1) : "—"}
          unit="km"
          tone="violet"
        />
      </div>

      <section>
        <SectionHeader
          title="Volume mingguan"
          trailing={<span className="text-[11px] text-muted">8 minggu · km</span>}
        />
        <Card className="p-4">
          <VolumeBars values={weekly} labels={labels} />
        </Card>
      </section>

      <section>
        <SectionHeader
          title="Riwayat"
          trailing={
            <div className="flex items-center gap-1 rounded-lg border border-line bg-surface p-0.5">
              {[
                { label: "Lari", value: true },
                { label: "Semua", value: false },
              ].map((option) => (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => setRunsOnly(option.value)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px] font-semibold transition",
                    runsOnly === option.value
                      ? "bg-volt text-on-volt"
                      : "text-muted hover:text-text",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          }
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Route className="h-6 w-6" />}
            title="Belum ada aktivitas"
            message={
              runsOnly
                ? "Belum ada lari tersimpan. Sinkronkan Strava atau matikan filter lari."
                : "Sinkronkan Strava untuk menarik aktivitas terbaru."
            }
            action={
              <Button
                label="Sinkronkan sekarang"
                icon={<RefreshCw className="h-4 w-4" />}
                onClick={onSync}
                busy={syncing}
              />
            }
          />
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {filtered.slice(0, 60).map((activity) => {
              const run = isRunActivity(activity);
              const Icon = run ? Footprints : Bike;
              return (
                <div
                  key={activity.stravaId}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                      run ? "bg-cyan/10" : "bg-violet/10",
                    )}
                  >
                    <Icon className={cn("h-4 w-4", run ? "text-cyan" : "text-violet")} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p className="truncate text-sm font-semibold text-text">
                        {typeLabel(activity.type)}
                      </p>
                      <span className="shrink-0 text-[10px] text-muted">
                        {formatDateShort(activity.startDate)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted">
                      {(activity.distanceM / 1000).toFixed(2)} km ·{" "}
                      {formatMoving(activity.movingTimeS)}
                      {activity.avgHr != null ? ` · ${Math.round(activity.avgHr)} bpm` : ""}
                      {activity.elevationM != null && activity.elevationM > 0
                        ? ` · ${Math.round(activity.elevationM)} m`
                        : ""}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-mono text-xs text-text">
                      {formatPacePerKm(activity.paceSecPerKm)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {Math.round(activity.relativeEffort ?? activity.trimp)} load
                    </p>
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </section>
    </div>
  );
}
