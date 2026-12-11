import { parseIsoDate } from "@/lib/format";
import type { DailyMetric } from "@/lib/types";
import { cn } from "./ui";

const W = 640;
const H = 180;
const PAD_L = 36;
const PAD_R = 12;
const PAD_T = 12;
const PAD_B = 24;

function buildPath(values: number[], maxY: number): string {
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;
  return values
    .map((value, index) => {
      const x = PAD_L + (values.length === 1 ? 0 : (index / (values.length - 1)) * innerW);
      const y = PAD_T + innerH - (Math.min(Math.max(value, 0), maxY) / maxY) * innerH;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function LoadChart({
  metrics,
  days = 42,
}: {
  metrics: DailyMetric[];
  days?: number;
}) {
  const data = metrics.length > days ? metrics.slice(metrics.length - days) : metrics;

  if (data.length < 3) {
    return (
      <ChartPlaceholder message="Butuh minimal 3 hari data latihan untuk grafik beban." />
    );
  }

  const maxValue = data.reduce(
    (value, metric) => Math.max(value, metric.ctl, metric.atl),
    0,
  );
  const maxY = Math.max(10, Math.ceil(maxValue * 1.25));
  const interval = Math.max(5, Math.round(maxY / 4));
  const ctl = buildPath(
    data.map((metric) => metric.ctl),
    maxY,
  );
  const atl = buildPath(
    data.map((metric) => metric.atl),
    maxY,
  );
  const innerH = H - PAD_T - PAD_B;
  const baseline = PAD_T + innerH;
  const firstX = PAD_L;
  const lastX = W - PAD_R;
  const area = `${ctl} L${lastX},${baseline} L${firstX},${baseline} Z`;

  const ticks: number[] = [];
  for (let value = 0; value <= maxY; value += interval) ticks.push(value);

  const labelIndices = data
    .map((_, index) => index)
    .filter((index) => index % 7 === 0 || index === data.length - 1);

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[190px] w-full"
        role="img"
        aria-label="Grafik fitness dan fatigue 42 hari terakhir"
      >
        <defs>
          <linearGradient id="ctlFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-cyan)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--color-cyan)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((tick) => {
          const y = PAD_T + innerH - (tick / maxY) * innerH;
          return (
            <g key={tick}>
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={y}
                y2={y}
                stroke="var(--color-line)"
                strokeWidth="1"
              />
              <text
                x={PAD_L - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="9"
                fill="var(--color-muted)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <path d={area} fill="url(#ctlFill)" />
        <path
          d={ctl}
          fill="none"
          stroke="var(--color-cyan)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={atl}
          fill="none"
          stroke="var(--color-violet)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />

        {labelIndices.map((index) => {
          const x =
            PAD_L + (index / (data.length - 1)) * (W - PAD_L - PAD_R);
          return (
            <text
              key={index}
              x={x}
              y={H - 6}
              textAnchor="middle"
              fontSize="9"
              fill="var(--color-muted)"
            >
              {(() => {
                const date = parseIsoDate(data[index].date);
                return `${date.getDate()}/${date.getMonth() + 1}`;
              })()}
            </text>
          );
        })}
      </svg>
      <div className="mt-1 flex items-center gap-4 px-1">
        <Legend color="bg-cyan" label="Fitness (CTL)" />
        <Legend color="bg-violet" label="Fatigue (ATL)" />
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
      <span className={cn("h-2 w-2 rounded-full", color)} />
      {label}
    </span>
  );
}

export function VolumeBars({
  values,
  labels,
  className,
}: {
  values: number[];
  labels: string[];
  className?: string;
}) {
  if (values.length === 0) {
    return <ChartPlaceholder message="Belum ada aktivitas untuk dihitung." />;
  }
  const maxValue = Math.max(...values, 1);

  return (
    <div className={cn("w-full", className)}>
      <div className="flex h-[160px] items-stretch gap-2">
        {values.map((value, index) => {
          const height = Math.max(4, Math.round((value / maxValue) * 100));
          const isLast = index === values.length - 1;
          return (
            <div
              key={`${labels[index]}-${index}`}
              className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
            >
              <span className="tabular text-[10px] leading-none text-muted">
                {value > 0 ? value.toFixed(0) : "—"}
              </span>
              <div className="flex w-full flex-1 items-end justify-center">
                <div
                  className={cn(
                    "w-full max-w-10 rounded-md transition-all",
                    isLast ? "bg-volt" : "bg-cyan/30",
                  )}
                  style={{ height: `${height}%` }}
                  title={`${labels[index]}: ${value.toFixed(1)} km`}
                />
              </div>
              <span className="text-[10px] leading-none text-muted">{labels[index]}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AcwrBar({ value }: { value: number }) {
  const clamped = Math.min(Math.max(value, 0), 2);
  return (
    <div className="relative h-7 w-full">
      <div className="absolute inset-x-0 top-2.5 h-2 rounded-full bg-surface-high" />
      <div
        className="absolute top-2.5 h-2 rounded-full bg-ok/45"
        style={{ left: "40%", width: "25%" }}
      />
      <div
        className="absolute top-0 h-7 w-[3px] rounded-full bg-volt shadow-[0_0_10px_rgba(200,255,61,0.5)]"
        style={{ left: `calc(${(clamped / 2) * 100}% - 1.5px)` }}
      />
      <div className="absolute inset-x-0 top-6 flex justify-between text-[9px] text-muted">
        <span>0</span>
        <span>0.8</span>
        <span>1.3</span>
        <span>2.0</span>
      </div>
    </div>
  );
}

export function ChartPlaceholder({ message }: { message: string }) {
  return (
    <div className="flex h-[160px] items-center justify-center rounded-xl border border-line bg-surface px-5 text-center text-sm text-muted">
      {message}
    </div>
  );
}
