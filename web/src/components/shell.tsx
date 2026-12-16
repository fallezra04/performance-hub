import {
  Activity,
  CalendarDays,
  Cloud,
  CloudOff,
  Home,
  Mail,
  MessageSquare,
  RefreshCw,
  Settings,
  Zap,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import type { Viewer } from "@/lib/auth";
import type { CloudState } from "@/lib/cloud";
import { GOALS, MODE_META } from "@/lib/domain";
import type { AthleteProfile } from "@/lib/types";
import { cn, Spinner } from "./ui";

function cloudLabel(state: CloudState): string {
  switch (state) {
    case "loading":
      return "Memuat data cloud…";
    case "saving":
      return "Menyimpan ke cloud…";
    case "saved":
      return "Tersimpan di cloud";
    case "error":
      return "Cloud gagal disinkronkan";
    default:
      return "Hanya di perangkat ini";
  }
}

export type View = "today" | "plan" | "activities" | "coach" | "settings";

const NAV: Array<{
  id: View;
  label: string;
  short: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: "today", label: "Hari ini", short: "Hari ini", icon: Home },
  { id: "plan", label: "Rencana", short: "Rencana", icon: CalendarDays },
  { id: "activities", label: "Aktivitas", short: "Aktivitas", icon: Activity },
  { id: "coach", label: "Coach", short: "Coach", icon: MessageSquare },
  { id: "settings", label: "Pengaturan", short: "Setelan", icon: Settings },
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function NavButton({
  item,
  active,
  onClick,
  compact = false,
}: {
  item: (typeof NAV)[number];
  active: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center gap-3 rounded-lg text-sm font-medium transition",
        compact
          ? "flex-col gap-1 px-1 py-2 text-[10px]"
          : "px-3 py-2.5",
        active
          ? compact
            ? "text-volt"
            : "bg-surface-high text-text"
          : "text-muted hover:bg-surface-high/60 hover:text-text",
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center rounded-md transition",
          compact ? "h-6 w-6" : "h-8 w-8",
          active ? "bg-volt/12 text-volt" : "text-muted group-hover:text-text",
        )}
      >
        <Icon className={compact ? "h-[18px] w-[18px]" : "h-[17px] w-[17px]"} />
      </span>
      <span className={compact ? "" : "flex-1 text-left"}>{compact ? item.short : item.label}</span>
      {!compact && active ? <span className="h-1.5 w-1.5 rounded-full bg-volt" /> : null}
    </button>
  );
}

export function AppShell({
  view,
  onNavigate,
  profile,
  viewer,
  connected,
  raceInDays,
  syncing,
  cloudState,
  onSync,
  children,
}: {
  view: View;
  onNavigate: (view: View) => void;
  profile: AthleteProfile;
  viewer: Viewer;
  connected: boolean;
  raceInDays: number | null;
  syncing: boolean;
  cloudState: CloudState;
  onSync: () => void;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-bg lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-surface/40 px-4 py-6 lg:flex">
        <div className="flex items-center gap-2.5 px-1">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-volt text-on-volt">
            <Zap className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight text-text">Performance Hub</p>
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">
              Analyze Your Training
            </p>
          </div>
        </div>

        <nav className="mt-8 flex flex-col gap-1">
          {NAV.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              active={view === item.id}
              onClick={() => onNavigate(item.id)}
            />
          ))}
        </nav>

        <div className="mt-auto space-y-3">
          <div className="rounded-xl border border-line bg-surface p-3">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
              {raceInDays != null ? "Menuju lomba" : "Mode latihan"}
            </p>
            {raceInDays != null ? (
              <p className="mt-1 text-2xl font-semibold leading-none text-volt tabular">
                {Math.max(0, raceInDays)}
                <span className="ml-1 text-xs font-normal text-muted">hari</span>
              </p>
            ) : (
              <p className="mt-1 text-lg font-semibold leading-none text-volt">
                {MODE_META[profile.mode].label}
              </p>
            )}
            <p className="mt-1.5 truncate text-[11px] text-muted">
              {GOALS[profile.goal].label} ·{" "}
              {profile.raceDate ?? `${profile.daysAvailable.length} hari/minggu`}
            </p>
          </div>

          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface-high px-3 py-2 text-xs font-semibold text-text transition hover:border-muted/60 disabled:text-muted"
          >
            {syncing ? (
              <Spinner className="h-3.5 w-3.5" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {syncing ? "Menyinkronkan…" : "Sinkronkan Strava"}
          </button>

          <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-high text-[11px] font-bold text-volt">
              {initials(profile.name) || "PH"}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-xs font-semibold text-text">{profile.name}</p>
              <p className="flex items-center gap-1 text-[10px] text-muted">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    connected ? "bg-ok" : "bg-warn",
                  )}
                />
                {connected ? "Strava terhubung" : "Belum terhubung"}
              </p>
              <p className="mt-1 flex items-center gap-1 truncate text-[10px] text-muted/80">
                <Mail className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {viewer.email ?? "Mode tamu · belum masuk"}
                </span>
              </p>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-muted/80">
                {cloudState === "loading" || cloudState === "saving" ? (
                  <Spinner className="h-3 w-3 shrink-0" />
                ) : cloudState === "saved" ? (
                  <Cloud className="h-3 w-3 shrink-0 text-ok" />
                ) : (
                  <CloudOff
                    className={cn(
                      "h-3 w-3 shrink-0",
                      cloudState === "error" ? "text-danger" : "text-muted",
                    )}
                  />
                )}
                <span className="truncate">{cloudLabel(cloudState)}</span>
              </p>
            </div>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center gap-2 px-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-volt text-on-volt">
              <Zap className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-bold text-text">Performance Hub</p>
              <p className="text-[9px] uppercase tracking-[0.14em] text-muted">
                {NAV.find((item) => item.id === view)?.label ?? "Hari ini"}
              </p>
            </div>
            <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-[10px] font-semibold text-volt">
              {raceInDays != null ? `${Math.max(0, raceInDays)} hari` : "Harian"}
            </span>
            <button
              type="button"
              onClick={onSync}
              disabled={syncing}
              aria-label="Sinkronkan Strava"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-muted transition hover:text-text disabled:text-muted/50"
            >
              {syncing ? (
                <Spinner className="h-4 w-4" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-14 lg:pt-8">
          {children}
        </main>

        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 px-2 pt-1.5 backdrop-blur lg:hidden">
          {NAV.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              active={view === item.id}
              onClick={() => onNavigate(item.id)}
              compact
            />
          ))}
        </nav>
      </div>
    </div>
  );
}
