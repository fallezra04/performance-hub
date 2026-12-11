"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Send, ShieldAlert, Sparkles, User } from "lucide-react";
import { Button, Card, cn, Pill, Spinner } from "./ui";
import { ModelSelect } from "./model-picker";
import { aiModelLabel } from "@/lib/ai-models";
import { GOALS, MODE_META } from "@/lib/domain";
import { formatDateTime } from "@/lib/format";
import type { AthleteProfile, ChatMessage, DailyMetric, TrainingPlan } from "@/lib/types";

const SUGGESTIONS = [
  "Bagaimana kondisi bebanku minggu ini?",
  "Sesi apa yang boleh kuganti kalau hujan?",
  "Jelaskan arti ACWR di halaman hari ini.",
  "Apakah rencanaku terlalu berat?",
];

export function CoachView({
  profile,
  plan,
  latest,
  busy,
  messages,
  model,
  onModelChange,
  onSend,
}: {
  profile: AthleteProfile;
  plan: TrainingPlan | null;
  latest: DailyMetric | null;
  busy: boolean;
  messages: ChatMessage[];
  model: string;
  onModelChange: (id: string) => void;
  onSend: (text: string) => void;
}) {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, busy]);

  function send(text: string) {
    const trimmed = text.trim();
    if (trimmed === "" || busy) return;
    onSend(trimmed);
    setInput("");
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            AI Coach
          </h1>
          <p className="mt-1 text-sm text-muted">
            Tanya soal beban, sesi, atau istirahat. Jawaban memakai konteks
            latihan Anda.
          </p>
        </div>
        <Pill label={aiModelLabel(model)} tone="volt" />
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Card className="flex h-[calc(100dvh-19rem)] min-h-[320px] flex-col overflow-hidden lg:h-[calc(100dvh-13rem)] lg:min-h-[420px]">
          <div
            ref={scrollRef}
            className="scrollbar-thin flex-1 space-y-4 overflow-y-auto p-4"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-volt/10 text-volt">
                  <Sparkles className="h-6 w-6" />
                </span>
                <p className="mt-4 text-sm font-semibold text-text">
                  Mulai percakapan
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                  Coach melihat profil, beban terakhir, dan minggu rencana yang
                  sedang berjalan. Bukan pengganti tenaga medis.
                </p>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    "flex gap-2.5",
                    message.role === "user" ? "flex-row-reverse" : "flex-row",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                      message.role === "user"
                        ? "bg-volt text-on-volt"
                        : "bg-surface-high text-volt",
                    )}
                  >
                    {message.role === "user" ? (
                      <User className="h-3.5 w-3.5" />
                    ) : (
                      <Bot className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                      message.role === "user"
                        ? "rounded-tr-sm bg-volt text-on-volt"
                        : "rounded-tl-sm border border-line bg-surface-high text-text",
                    )}
                  >
                    <p className="whitespace-pre-wrap break-words">{message.content}</p>
                    <p
                      className={cn(
                        "mt-1.5 text-[9px]",
                        message.role === "user" ? "text-on-volt/60" : "text-muted",
                      )}
                    >
                      {formatDateTime(message.createdAt)}
                    </p>
                  </div>
                </div>
              ))
            )}

            {busy ? (
              <div className="flex gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-high text-volt">
                  <Bot className="h-3.5 w-3.5" />
                </span>
                <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-line bg-surface-high px-3.5 py-3 text-xs text-muted">
                  <Spinner className="h-3.5 w-3.5" />
                  Coach sedang menyusun jawaban…
                </div>
              </div>
            ) : null}
          </div>

          <div className="border-t border-line bg-surface p-3">
            {messages.length === 0 ? (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => send(suggestion)}
                    className="rounded-full border border-line bg-surface-high px-3 py-1.5 text-[11px] text-muted transition hover:border-volt/40 hover:text-text"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    send(input);
                  }
                }}
                rows={1}
                maxLength={4000}
                placeholder="Tulis pertanyaan…"
                className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-line bg-surface-high px-3.5 py-3 text-sm text-text outline-none transition placeholder:text-muted/60 focus:border-volt"
              />
              <Button
                label="Kirim"
                icon={<Send className="h-4 w-4" />}
                onClick={() => send(input)}
                disabled={input.trim() === "" || busy}
                className="h-11 shrink-0 px-4"
              />
            </div>
          </div>
        </Card>

        <div className="space-y-3">
          <Card className="p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              Konteks coach
            </p>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">Mode</dt>
                <dd className="font-medium text-text">
                  {MODE_META[profile.mode].label}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">Target</dt>
                <dd className="font-medium text-text">{GOALS[profile.goal].label}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">Lomba</dt>
                <dd className="font-medium text-text">
                  {profile.raceDate ?? "Tanpa tanggal"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">Fitness</dt>
                <dd className="font-mono text-cyan">{latest ? latest.ctl.toFixed(0) : "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">Fatigue</dt>
                <dd className="font-mono text-violet">{latest ? latest.atl.toFixed(0) : "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">ACWR</dt>
                <dd className="font-mono text-text">
                  {latest && latest.acwr > 0 ? latest.acwr.toFixed(2) : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted">Minggu rencana</dt>
                <dd className="font-medium text-text">
                  {plan
                    ? `${plan.weeks.find((week) => week.sessions.some((session) => session.date === new Date().toISOString().slice(0, 10)))?.weekIndex ?? 1}/${plan.weeks.length}`
                    : "—"}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              Model AI
            </p>
            <ModelSelect
              value={model}
              onChange={onModelChange}
              className="mt-2.5"
            />
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Pilihan mengikuti model Gemini free tier. Model yang lebih besar
              lebih pintar, tetapi jawabannya lebih lambat dan kuotanya cepat
              habis.
            </p>
          </Card>

          <Card tone="warn" className="flex gap-2.5 p-3.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            <p className="text-[11px] leading-relaxed text-muted">
              Coach tidak mendiagnosis cedera. Bila nyeri menetap, hentikan
              latihan dan konsultasikan ke tenaga medis.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
