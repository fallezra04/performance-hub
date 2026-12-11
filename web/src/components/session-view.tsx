"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Brain, Check, SkipForward } from "lucide-react";
import { sessionVisual } from "./session-tile";
import { Button, Card, cn, MetricCard, Pill, toneClasses } from "./ui";
import { SESSION_META } from "@/lib/domain";
import {
  daysBetween,
  formatDateShort,
  formatPace,
} from "@/lib/format";
import type { SessionStatus, TrainingSession } from "@/lib/types";

export function SessionView({
  session,
  saving,
  onBack,
  onMark,
}: {
  session: TrainingSession;
  saving: boolean;
  onBack: () => void;
  onMark: (
    status: SessionStatus,
    rpe: number,
    pain: number,
    notes: string | null,
  ) => void;
}) {
  const [rpe, setRpe] = useState(session.rpe ?? 5);
  const [pain, setPain] = useState(session.pain ?? 0);
  const [notes, setNotes] = useState(session.notes ?? "");

  useEffect(() => {
    setRpe(session.rpe ?? 5);
    setPain(session.pain ?? 0);
    setNotes(session.notes ?? "");
  }, [session.id, session.rpe, session.pain, session.notes]);

  const isRest = session.type === "rest";
  const { icon: Icon, tone } = sessionVisual(session.type);
  const daysTo = daysBetween(new Date(), session.date);
  const relative =
    daysTo === 0 ? "hari ini" : daysTo > 0 ? `${daysTo} hari lagi` : `${-daysTo} hari lalu`;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition hover:text-text"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Kembali
      </button>

      <header className="flex items-start gap-3">
        <span
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
            toneClasses[tone].bg,
          )}
        >
          <Icon className={cn("h-6 w-6", isRest ? "text-muted" : toneClasses[tone].text)} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight text-text sm:text-2xl">
            {session.title}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {formatDateShort(session.date)} · {relative} ·{" "}
            {SESSION_META[session.type].label}
          </p>
        </div>
        <Pill
          label={session.status === "completed" ? "Selesai" : session.status === "skipped" ? "Lewat" : "Belum"}
          tone={session.status === "completed" ? "ok" : session.status === "skipped" ? "muted" : "volt"}
        />
      </header>

      {!isRest ? (
        <div className="grid grid-cols-3 gap-2.5">
          <MetricCard
            label="Jarak"
            value={session.distanceKm != null ? session.distanceKm.toFixed(1) : "—"}
            unit="km"
          />
          <MetricCard
            label="Durasi"
            value={session.durationMin != null ? String(session.durationMin) : "—"}
            unit="min"
          />
          <MetricCard
            label="Pace"
            value={session.targetPaceSecPerKm != null ? formatPace(session.targetPaceSecPerKm) : "—"}
            unit="/km"
            tone="volt"
          />
        </div>
      ) : null}

      {session.description ? (
        <Card className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            Cara melakukan
          </p>
          <p className="mt-2 text-sm leading-relaxed text-text">{session.description}</p>
          {session.targetZone ? (
            <div className="mt-3">
              <Pill label={`Zona ${session.targetZone}`} tone="cyan" />
            </div>
          ) : null}
        </Card>
      ) : null}

      {session.rationale ? (
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-volt" />
            <p className="text-sm font-semibold text-text">Kenapa sesi ini?</p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">{session.rationale}</p>
        </Card>
      ) : null}

      {!isRest ? (
        <Card className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            Catatan sesi
          </p>

          <div className="mt-4 space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text">RPE (1-10)</span>
                <span className="font-mono text-sm text-volt">{rpe}</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={rpe}
                onChange={(event) => setRpe(Number(event.target.value))}
                className="mt-2 w-full accent-volt"
                aria-label="RPE"
              />
              <div className="flex justify-between text-[10px] text-muted">
                <span>Sangat mudah</span>
                <span>Maksimal</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-text">Nyeri (0-10)</span>
                <span
                  className={cn(
                    "font-mono text-sm",
                    pain >= 4 ? "text-danger" : "text-text",
                  )}
                >
                  {pain}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={pain}
                onChange={(event) => setPain(Number(event.target.value))}
                className={cn("mt-2 w-full", pain >= 4 ? "accent-danger" : "accent-volt")}
                aria-label="Nyeri"
              />
              {pain >= 4 ? (
                <p className="mt-2 text-[11px] leading-relaxed text-warn">
                  Nyeri 4/10 ke atas: hentikan sesi kualitas dan ganti dengan
                  recovery atau istirahat.
                </p>
              ) : null}
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                Catatan (opsional)
              </label>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={500}
                placeholder="Mis. cuaca panas, kaki terasa berat di km 4"
                className="min-h-[80px] w-full resize-y rounded-xl border border-line bg-surface-high px-3.5 py-3 text-sm text-text outline-none transition placeholder:text-muted/60 focus:border-volt"
              />
            </div>
          </div>
        </Card>
      ) : null}

      <div className="space-y-2.5 pb-4">
        {isRest ? (
          <Button
            label="Tandai istirahat selesai"
            icon={<Check className="h-4 w-4" />}
            busy={saving}
            onClick={() => onMark("completed", rpe, pain, notes.trim() || null)}
            className="w-full"
          />
        ) : (
          <>
            <Button
              label="Tandai selesai"
              icon={<Check className="h-4 w-4" />}
              busy={saving}
              onClick={() => onMark("completed", rpe, pain, notes.trim() || null)}
              className="w-full"
            />
            <Button
              label="Lewati sesi ini"
              variant="secondary"
              icon={<SkipForward className="h-4 w-4" />}
              disabled={saving}
              onClick={() => onMark("skipped", rpe, pain, notes.trim() || null)}
              className="w-full"
            />
            <p className="pt-1 text-center text-[11px] leading-relaxed text-muted">
              RPE dan nyeri hanya tersimpan di browser ini. Tidak dikirim ke Strava.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
