export const PHASES = ["base", "build", "peak", "taper", "deload"];
export const SESSION_TYPES = [
  "easy",
  "long",
  "tempo",
  "interval",
  "recovery",
  "rest",
  "cross",
];
export const ZONES = ["Z1", "Z2", "Z3", "Z4", "Z5"];

const KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function isKey(value: unknown): value is string {
  return typeof value === "string" && KEY_PATTERN.test(value);
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function checkString(
  errors: string[],
  path: string,
  value: unknown,
  maxLength?: number,
): void {
  if (typeof value !== "string") {
    errors.push(`${path} harus berupa string`);
    return;
  }
  if (maxLength !== undefined && value.length > maxLength) {
    errors.push(`${path} maksimal ${maxLength} karakter`);
  }
}

function checkNullableNumber(
  errors: string[],
  path: string,
  value: unknown,
  options: { integer?: boolean; positive?: boolean } = {},
): void {
  if (value === null) return;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    errors.push(`${path} harus berupa angka atau null`);
    return;
  }
  if (options.integer && !Number.isInteger(value)) {
    errors.push(`${path} harus berupa bilangan bulat`);
  }
  if (options.positive && value <= 0) {
    errors.push(`${path} harus lebih besar dari 0`);
  }
  if (!options.positive && value < 0) {
    errors.push(`${path} tidak boleh negatif`);
  }
}

function validateSession(errors: string[], path: string, session: unknown): void {
  if (!isObject(session)) {
    errors.push(`${path} harus berupa object`);
    return;
  }

  if (
    !Number.isInteger(session.dayOfWeek) ||
    (session.dayOfWeek as number) < 1 ||
    (session.dayOfWeek as number) > 7
  ) {
    errors.push(`${path}.dayOfWeek harus bilangan bulat 1-7`);
  }
  if (!SESSION_TYPES.includes(session.type as string)) {
    errors.push(`${path}.type harus salah satu: ${SESSION_TYPES.join(", ")}`);
  }
  if (typeof session.title !== "string" || session.title.trim() === "") {
    errors.push(`${path}.title harus string tidak kosong`);
  }

  checkString(errors, `${path}.description`, session.description, 300);
  checkString(errors, `${path}.rationale`, session.rationale, 240);
  checkNullableNumber(errors, `${path}.distanceKm`, session.distanceKm);
  checkNullableNumber(errors, `${path}.durationMin`, session.durationMin, { integer: true });
  checkNullableNumber(errors, `${path}.targetPaceSecPerKm`, session.targetPaceSecPerKm, {
    integer: true,
    positive: true,
  });

  if (session.targetZone !== null && !ZONES.includes(session.targetZone as string)) {
    errors.push(`${path}.targetZone harus salah satu: ${ZONES.join(", ")} atau null`);
  }
}

function validateWeek(errors: string[], path: string, week: unknown): void {
  if (!isObject(week)) {
    errors.push(`${path} harus berupa object`);
    return;
  }

  if (!Number.isInteger(week.weekIndex) || (week.weekIndex as number) < 1) {
    errors.push(`${path}.weekIndex harus bilangan bulat >= 1`);
  }
  if (!PHASES.includes(week.phase as string)) {
    errors.push(`${path}.phase harus salah satu: ${PHASES.join(", ")}`);
  }
  if (
    typeof week.targetVolumeKm !== "number" ||
    !Number.isFinite(week.targetVolumeKm) ||
    week.targetVolumeKm <= 0
  ) {
    errors.push(`${path}.targetVolumeKm harus angka > 0`);
  }

  checkString(errors, `${path}.focus`, week.focus, 120);

  if (!Array.isArray(week.sessions) || week.sessions.length === 0) {
    errors.push(`${path}.sessions harus array dan tidak boleh kosong`);
    return;
  }
  week.sessions.forEach((session, index) => {
    validateSession(errors, `${path}.sessions[${index}]`, session);
  });
}

export function validatePlanPayload(plan: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!isObject(plan)) {
    return { ok: false, errors: ["plan harus berupa object"] };
  }

  checkString(errors, "summary", plan.summary, 400);

  if (!Array.isArray(plan.weeks) || plan.weeks.length === 0) {
    errors.push("weeks harus array dan tidak boleh kosong");
    return { ok: false, errors };
  }
  plan.weeks.forEach((week, index) => validateWeek(errors, `weeks[${index}]`, week));

  if (!Array.isArray(plan.warnings)) {
    errors.push("warnings harus berupa array");
  } else if (plan.warnings.some((warning) => typeof warning !== "string")) {
    errors.push("warnings hanya boleh berisi string");
  }

  return { ok: errors.length === 0, errors };
}
