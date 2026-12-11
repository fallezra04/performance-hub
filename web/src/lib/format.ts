const WEEKDAYS = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
];

const WEEKDAYS_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export function dayOf(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

export function addDays(value: Date, days: number): Date {
  const next = dayOf(value);
  next.setDate(next.getDate() + days);
  return next;
}

export function mondayOf(value: Date): Date {
  const day = dayOf(value);
  const weekday = day.getDay() === 0 ? 7 : day.getDay();
  return addDays(day, 1 - weekday);
}

export function isoDate(value: Date): string {
  const day = dayOf(value);
  const month = String(day.getMonth() + 1).padStart(2, "0");
  const date = String(day.getDate()).padStart(2, "0");
  return `${day.getFullYear()}-${month}-${date}`;
}

export function parseIsoDate(value: string): Date {
  const parts = value.slice(0, 10).split("-");
  if (parts.length === 3) {
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }
  return new Date(value);
}

export function daysBetween(from: Date | string, to: Date | string): number {
  const start = typeof from === "string" ? parseIsoDate(from) : dayOf(from);
  const end = typeof to === "string" ? parseIsoDate(to) : dayOf(to);
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

export function weekdayName(weekday: number): string {
  return WEEKDAYS[Math.min(Math.max(weekday - 1, 0), 6)];
}

export function weekdayShort(weekday: number): string {
  return WEEKDAYS_SHORT[Math.min(Math.max(weekday - 1, 0), 6)];
}

export function formatDateShort(value: Date | string): string {
  const date = typeof value === "string" ? parseIsoDate(value) : value;
  const weekday = date.getDay() === 0 ? 7 : date.getDay();
  return `${weekdayShort(weekday)}, ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
}

export function formatDateLong(value: Date | string): string {
  const date = typeof value === "string" ? parseIsoDate(value) : value;
  const weekday = date.getDay() === 0 ? 7 : date.getDay();
  return `${weekdayName(weekday)}, ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatMonthYear(value: Date | string): string {
  const date = typeof value === "string" ? parseIsoDate(value) : value;
  return `${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDateTime(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return `${formatDateShort(date)} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
}

export function formatPace(secPerKm?: number | null): string {
  if (secPerKm == null || secPerKm <= 0) return "—";
  return `${Math.floor(secPerKm / 60)}:${String(secPerKm % 60).padStart(2, "0")}`;
}

export function formatPacePerKm(secPerKm?: number | null): string {
  if (secPerKm == null || secPerKm <= 0) return "—";
  return `${formatPace(secPerKm)}/km`;
}

export function formatRaceTime(seconds?: number | null): string {
  if (seconds == null || seconds <= 0) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function formatDurationMin(minutes?: number | null): string {
  if (minutes == null || minutes <= 0) return "—";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}j` : `${hours}j ${rest}m`;
}

export function formatDistance(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return "—";
  if (km >= 100) return `${km.toFixed(0)} km`;
  if (Number.isInteger(km)) return `${km.toFixed(0)} km`;
  return `${km.toFixed(1)} km`;
}

export function formatDelta(value: number, suffix = ""): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}${suffix}`;
}

export function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
