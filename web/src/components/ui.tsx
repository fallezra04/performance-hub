import type { InputHTMLAttributes, ReactNode } from "react";
import { Loader2 } from "lucide-react";

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export type Tone = "cyan" | "volt" | "violet" | "ok" | "warn" | "danger" | "muted";

export const toneClasses: Record<
  Tone,
  { text: string; bg: string; border: string; dot: string }
> = {
  cyan: {
    text: "text-cyan",
    bg: "bg-cyan/10",
    border: "border-cyan/30",
    dot: "bg-cyan",
  },
  volt: {
    text: "text-volt",
    bg: "bg-volt/10",
    border: "border-volt/30",
    dot: "bg-volt",
  },
  violet: {
    text: "text-violet",
    bg: "bg-violet/10",
    border: "border-violet/30",
    dot: "bg-violet",
  },
  ok: {
    text: "text-ok",
    bg: "bg-ok/10",
    border: "border-ok/30",
    dot: "bg-ok",
  },
  warn: {
    text: "text-warn",
    bg: "bg-warn/10",
    border: "border-warn/30",
    dot: "bg-warn",
  },
  danger: {
    text: "text-danger",
    bg: "bg-danger/10",
    border: "border-danger/30",
    dot: "bg-danger",
  },
  muted: {
    text: "text-muted",
    bg: "bg-surface-high",
    border: "border-line",
    dot: "bg-muted",
  },
};

export function Card({
  children,
  className,
  onClick,
  tone,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  tone?: Tone;
}) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        "rounded-xl border bg-surface",
        tone ? toneClasses[tone].border : "border-line",
        onClick &&
          "cursor-pointer transition-colors hover:border-muted/50 hover:bg-surface-plus focus-visible:border-volt",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  trailing,
  className,
}: {
  title: string;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-2.5 mt-1 flex items-end justify-between gap-3", className)}>
      <h2 className="text-[15px] font-semibold tracking-tight text-text">{title}</h2>
      {trailing}
    </div>
  );
}

export function Pill({
  label,
  tone = "muted",
  className,
}: {
  label: string;
  tone?: Tone;
  className?: string;
}) {
  const styles = toneClasses[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em]",
        styles.text,
        styles.bg,
        styles.border,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", styles.dot)} />
      {label}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  unit,
  footnote,
  tone = "muted",
  className,
}: {
  label: string;
  value: string;
  unit?: string;
  footnote?: string;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-xl border border-line bg-surface p-3.5",
        className,
      )}
    >
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
        {label}
      </span>
      <div className="mt-2 flex items-baseline gap-1">
        <span
          className={cn(
            "tabular text-2xl font-semibold leading-none",
            toneClasses[tone].text,
          )}
        >
          {value}
        </span>
        {unit ? <span className="text-xs text-muted">{unit}</span> : null}
      </div>
      {footnote ? (
        <span className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-muted">
          {footnote}
        </span>
      ) : null}
    </div>
  );
}

export function Button({
  label,
  onClick,
  icon,
  variant = "primary",
  busy = false,
  disabled = false,
  type = "button",
  className,
}: {
  label: string;
  onClick?: () => void;
  icon?: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  busy?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
}) {
  const variants = {
    primary:
      "bg-volt text-on-volt hover:brightness-105 active:brightness-95 disabled:bg-surface-high disabled:text-muted",
    secondary:
      "border border-line bg-surface-high text-text hover:border-muted/60 hover:bg-surface-plus disabled:text-muted",
    ghost: "text-muted hover:bg-surface-high hover:text-text disabled:text-muted/50",
    danger:
      "border border-danger/40 bg-danger/10 text-danger hover:bg-danger/15 disabled:text-muted",
  } as const;

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:cursor-not-allowed",
        variants[variant],
        className,
      )}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {label}
    </button>
  );
}

export function SelectPill({
  label,
  selected,
  onClick,
  icon,
  className,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition",
        selected
          ? "border-volt bg-volt text-on-volt"
          : "border-line bg-surface-high text-text hover:border-muted/60",
        className,
      )}
    >
      {icon}
      {label}
    </button>
  );
}

export function EmptyState({
  title,
  message,
  action,
  icon,
}: {
  title: string;
  message: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="text-muted">{icon}</div>
      <h3 className="mt-3 text-base font-semibold text-text">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{message}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </Card>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card tone="danger" className="flex items-start gap-3 p-3.5">
      <span className="mt-0.5 text-danger">!</span>
      <p className="flex-1 text-sm leading-relaxed text-muted">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="text-xs font-semibold text-volt hover:underline"
        >
          Coba lagi
        </button>
      ) : null}
    </Card>
  );
}

export const inputClass =
  "w-full rounded-xl border border-line bg-surface-high px-3.5 py-3 text-sm text-text outline-none transition placeholder:text-muted/60 focus:border-volt";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="block">
      <label className="block">
        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
          {label}
        </span>
        {children}
      </label>
      {hint ? <span className="mt-1.5 block text-[11px] text-muted">{hint}</span> : null}
      {error ? <span className="mt-1.5 block text-[11px] text-danger">{error}</span> : null}
    </div>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputClass, props.className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-4 w-4 animate-spin", className)} />;
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl border border-line bg-surface",
        className,
      )}
    />
  );
}

export function Toast({
  message,
  tone = "muted",
}: {
  message: string;
  tone?: Tone;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 sm:bottom-6 sm:justify-end">
      <div
        className={cn(
          "pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur",
          toneClasses[tone].border,
          "bg-surface-high/95",
        )}
      >
        <span className={cn("mt-0.5 h-2 w-2 shrink-0 rounded-full", toneClasses[tone].dot)} />
        <span className="leading-relaxed text-text">{message}</span>
      </div>
    </div>
  );
}
