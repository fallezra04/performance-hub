import {
  BedDouble,
  Bike,
  ChevronRight,
  Footprints,
  Gauge,
  Moon,
  Route,
  Zap,
} from "lucide-react";
import type { ComponentType } from "react";
import {
  formatDateShort,
  formatDistance,
  formatDurationMin,
  formatPacePerKm,
} from "@/lib/format";
import { SESSION_META } from "@/lib/domain";
import type { SessionType, TrainingSession } from "@/lib/types";
import { Card, cn, Pill, toneClasses, type Tone } from "./ui";

export function sessionVisual(type: SessionType): {
  icon: ComponentType<{ className?: string }>;
  tone: Tone;
} {
  switch (type) {
    case "long":
      return { icon: Route, tone: "cyan" };
    case "tempo":
      return { icon: Gauge, tone: "warn" };
    case "interval":
      return { icon: Zap, tone: "danger" };
    case "recovery":
      return { icon: Moon, tone: "ok" };
    case "rest":
      return { icon: BedDouble, tone: "muted" };
    case "cross":
      return { icon: Bike, tone: "violet" };
    case "easy":
    default:
      return { icon: Footprints, tone: "cyan" };
  }
}

export function sessionMetaLine(session: TrainingSession, showDate: boolean): string {
  const parts: string[] = [];
  if (showDate) parts.push(formatDateShort(session.date));
  if (session.distanceKm != null && session.distanceKm > 0) {
    parts.push(formatDistance(session.distanceKm));
  }
  if (session.targetPaceSecPerKm != null) {
    parts.push(formatPacePerKm(session.targetPaceSecPerKm));
  }
  if (session.targetZone) parts.push(session.targetZone);
  if (session.durationMin != null && session.distanceKm == null) {
    parts.push(formatDurationMin(session.durationMin));
  }
  return parts.join(" · ");
}

export function SessionTile({
  session,
  showDate = false,
  onClick,
}: {
  session: TrainingSession;
  showDate?: boolean;
  onClick?: () => void;
}) {
  const isRest = session.type === "rest";
  const { icon: Icon, tone } = sessionVisual(session.type);
  const meta = sessionMetaLine(session, showDate);
  const label = SESSION_META[session.type].label;

  return (
    <Card
      onClick={onClick}
      className="flex items-center gap-3 px-3.5 py-3"
    >
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          toneClasses[tone].bg,
        )}
      >
        <Icon className={cn("h-[18px] w-[18px]", isRest ? "text-muted" : toneClasses[tone].text)} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p
            className={cn(
              "truncate text-sm font-semibold",
              isRest ? "text-muted" : "text-text",
            )}
          >
            {session.title}
          </p>
          {isRest ? null : (
            <span className="hidden shrink-0 text-[10px] uppercase tracking-[0.08em] text-muted sm:inline">
              {label}
            </span>
          )}
        </div>
        {meta ? <p className="mt-0.5 truncate text-[11px] text-muted">{meta}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {session.status === "completed" ? (
          <Pill label="Selesai" tone="ok" />
        ) : session.status === "skipped" ? (
          <Pill label="Lewat" tone="muted" />
        ) : (
          <ChevronRight
            className={cn("h-4 w-4", isRest ? "text-line" : "text-muted")}
          />
        )}
      </div>
    </Card>
  );
}
