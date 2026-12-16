import { requireStravaConfig } from "./config";
import { stravaError } from "./http";
import type { StravaTokenRecord } from "./store";

export const STRAVA_SCOPE = "read,activity:read_all";
const AUTHORIZE_URL = "https://www.strava.com/oauth/authorize";
const TOKEN_URL = "https://www.strava.com/oauth/token";
const DEAUTHORIZE_URL = "https://www.strava.com/oauth/deauthorize";
const API_BASE = "https://www.strava.com/api/v3";

async function postForm(
  url: string,
  body: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        ...headers,
      },
      body: new URLSearchParams(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const name = (error as Error).name;
    throw stravaError(
      name === "TimeoutError" ? "Strava tidak merespons (timeout)" : "Gagal menghubungi Strava",
    );
  }

  if (!response.ok) {
    throw stravaError(`Strava menolak permintaan (HTTP ${response.status})`);
  }

  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    throw stravaError("Respons Strava tidak valid");
  }
}

function normalizeToken(
  data: Record<string, unknown>,
  fallbackAthleteId: number | null = null,
): StravaTokenRecord {
  const athlete = data.athlete as Record<string, unknown> | undefined;
  const accessToken = data.access_token;
  const refreshToken = data.refresh_token;
  const expiresAt = Number(data.expires_at);
  const athleteId = Number(athlete?.id ?? fallbackAthleteId);

  if (
    typeof accessToken !== "string" ||
    typeof refreshToken !== "string" ||
    !Number.isFinite(expiresAt) ||
    !Number.isInteger(athleteId) ||
    athleteId <= 0
  ) {
    throw stravaError("Respons token Strava tidak lengkap");
  }

  return {
    accessToken,
    refreshToken,
    expiresAt,
    athleteId,
    scope:
      typeof data.scope === "string" && data.scope.length > 0 ? data.scope : STRAVA_SCOPE,
  };
}

/** URL callback yang dikirim ke Strava; host-nya harus sama dengan Authorization Callback Domain di setelan Strava. */
export function callbackUrlFrom(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/api/strava/callback`;
}

export function buildAuthorizeUrl(key: string, baseUrl: string): string {
  const { clientId } = requireStravaConfig();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrlFrom(baseUrl),
    response_type: "code",
    approval_prompt: "auto",
    scope: STRAVA_SCOPE,
    state: key,
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

export async function exchangeCode(code: string): Promise<StravaTokenRecord> {
  const { clientId, clientSecret } = requireStravaConfig();
  const data = await postForm(TOKEN_URL, {
    client_id: clientId,
    client_secret: clientSecret,
    code,
    grant_type: "authorization_code",
  });
  return normalizeToken(data);
}

export async function refreshAccessToken(
  refreshTokenValue: string,
  fallbackAthleteId: number | null = null,
): Promise<StravaTokenRecord> {
  const { clientId, clientSecret } = requireStravaConfig();
  const data = await postForm(TOKEN_URL, {
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshTokenValue,
    grant_type: "refresh_token",
  });
  return normalizeToken(data, fallbackAthleteId);
}

export async function deauthorize(accessToken: string): Promise<void> {
  requireStravaConfig();
  await postForm(
    DEAUTHORIZE_URL,
    { access_token: accessToken },
    { authorization: `Bearer ${accessToken}` },
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchActivities(
  accessToken: string,
  after: Date,
): Promise<Record<string, unknown>[]> {
  const collected: Record<string, unknown>[] = [];
  let lastRequest = 0;

  for (let page = 1; page <= 5; page += 1) {
    const elapsed = Date.now() - lastRequest;
    if (lastRequest > 0 && elapsed < 1000) await sleep(1000 - elapsed);
    lastRequest = Date.now();

    const params = new URLSearchParams({
      after: String(Math.floor(after.getTime() / 1000)),
      per_page: "100",
      page: String(page),
    });

    let response: Response;
    try {
      response = await fetch(`${API_BASE}/athlete/activities?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw stravaError("Gagal menghubungi Strava");
    }

    if (response.status === 401) {
      throw stravaError("Akses Strava kedaluwarsa. Hubungkan ulang.");
    }
    if (response.status === 429) {
      throw stravaError("Batas 100 permintaan Strava tercapai. Coba lagi 15 menit lagi.");
    }
    if (!response.ok) {
      throw stravaError(`Strava mengembalikan status ${response.status}.`);
    }

    let decoded: unknown;
    try {
      decoded = await response.json();
    } catch {
      throw stravaError("Format respons Strava tidak dikenali.");
    }
    if (!Array.isArray(decoded)) throw stravaError("Format respons Strava tidak dikenali.");

    for (const item of decoded) {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        collected.push(item as Record<string, unknown>);
      }
    }

    if (decoded.length < 100) break;

    const usage = response.headers.get("x-ratelimit-usage");
    if (usage) {
      const parts = usage.split(",");
      if (parts.length > 1 && Number.parseInt(parts[1].trim(), 10) > 90) break;
    }
  }

  return collected;
}
