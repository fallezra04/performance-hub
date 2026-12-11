export class AppError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message: string) => new AppError(400, "BAD_REQUEST", message);
export const notConnected = (message = "Belum terhubung ke Strava") =>
  new AppError(404, "NOT_CONNECTED", message);
export const stravaError = (message = "Gagal menghubungi Strava") =>
  new AppError(502, "STRAVA_ERROR", message);
export const aiUnavailable = (message = "Layanan AI belum dikonfigurasi") =>
  new AppError(503, "AI_UNAVAILABLE", message);
export const aiBadOutput = (message = "Keluaran AI tidak valid") =>
  new AppError(422, "AI_BAD_OUTPUT", message);

export function errorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return Response.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  console.error("[api] unexpected", error);
  return Response.json(
    { error: "Terjadi kesalahan pada server", code: "INTERNAL" },
    { status: 500 },
  );
}

export function jsonError(status: number, code: string, message: string): Response {
  return Response.json({ error: message, code }, { status });
}
