"use client";

import { Check, ChevronDown } from "lucide-react";
import {
  AI_MODELS,
  AI_MODEL_SPEED_LABEL,
  type AiModelSpeed,
} from "@/lib/ai-models";
import { cn, inputClass, toneClasses, type Tone } from "./ui";

const SPEED_TONE: Record<AiModelSpeed, Tone> = {
  fast: "ok",
  balanced: "cyan",
  slow: "warn",
};

export function ModelPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="grid gap-2">
      {AI_MODELS.map((model) => {
        const selected = model.id === value;
        return (
          <button
            key={model.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(model.id)}
            className={cn(
              "rounded-xl border px-3.5 py-3 text-left transition",
              selected
                ? "border-volt bg-volt/10"
                : "border-line bg-surface-high hover:border-muted/60",
            )}
          >
            <span className="flex items-start gap-2.5">
              <span
                className={cn(
                  "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                  selected ? "border-volt bg-volt text-on-volt" : "border-muted/50",
                )}
              >
                {selected ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={cn(
                      "text-sm font-semibold",
                      selected ? "text-volt" : "text-text",
                    )}
                  >
                    {model.label}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.06em]",
                      toneClasses[SPEED_TONE[model.speed]].text,
                      toneClasses[SPEED_TONE[model.speed]].bg,
                      toneClasses[SPEED_TONE[model.speed]].border,
                    )}
                  >
                    {AI_MODEL_SPEED_LABEL[model.speed]}
                  </span>
                </span>
                <span className="mt-1 block text-[11px] leading-relaxed text-muted">
                  {model.summary}
                </span>
                <span className="mt-1 block text-[10px] leading-relaxed text-muted/80">
                  {model.detail}
                </span>
                <span className="mt-1 block font-mono text-[10px] text-muted/60">
                  {model.id}
                </span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ModelSelect({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select
        aria-label="Pilih model AI"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(inputClass, "appearance-none pr-9 text-xs")}
      >
        {AI_MODELS.map((model) => (
          <option key={model.id} value={model.id}>
            {model.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
    </div>
  );
}
