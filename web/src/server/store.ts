import fs from "node:fs/promises";
import path from "node:path";
import { serverConfig } from "./config";
import { getSupabaseAdmin, STORE_TABLE } from "./supabase";

export interface StravaTokenRecord {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  athleteId: number;
  scope: string;
}

export interface StoreRecord {
  strava: StravaTokenRecord;
  createdAt: string;
}

type StoreData = Record<string, StoreRecord>;

export type StoreBackend = "supabase" | "file";

export interface StoreStatus {
  /** Backend yang dipakai proses ini. */
  backend: StoreBackend;
  configured: boolean;
  table: string;
  /** Error Supabase terakhir; null bila operasi terakhir berhasil. */
  lastError: string | null;
}

/* ------------------------------------------------------------------ */
/* File backend (fallback bila Supabase belum siap)                    */
/* ------------------------------------------------------------------ */

const memory: StoreData = {};
let queue: Promise<unknown> = Promise.resolve();
let fileStoreAvailable = true;

function filePath(): string {
  return path.join(serverConfig.dataDir, "store.json");
}

async function readAll(): Promise<StoreData> {
  if (!fileStoreAvailable) return { ...memory };
  try {
    const text = await fs.readFile(filePath(), "utf8");
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as StoreData;
    }
    return {};
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return {};
    fileStoreAvailable = false;
    return { ...memory };
  }
}

async function writeAll(data: StoreData): Promise<void> {
  if (!fileStoreAvailable) {
    for (const key of Object.keys(memory)) delete memory[key];
    Object.assign(memory, data);
    return;
  }
  try {
    await fs.mkdir(path.dirname(filePath()), { recursive: true });
    const temporary = `${filePath()}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(data, null, 2), "utf8");
    await fs.rename(temporary, filePath());
  } catch {
    fileStoreAvailable = false;
    for (const key of Object.keys(memory)) delete memory[key];
    Object.assign(memory, data);
  }
}

function mutate<T>(task: (data: StoreData) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const data = await readAll();
    const result = await task(data);
    await writeAll(data);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

async function fileGet(key: string): Promise<StoreRecord | null> {
  const data = await readAll();
  return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
}

function fileSave(key: string, record: StoreRecord): Promise<StoreRecord> {
  return mutate((data) => {
    data[key] = record;
    return record;
  });
}

function fileDelete(key: string): Promise<boolean> {
  return mutate((data) => {
    const existed = Object.prototype.hasOwnProperty.call(data, key);
    delete data[key];
    return existed;
  });
}

/* ------------------------------------------------------------------ */
/* Supabase backend                                                     */
/* ------------------------------------------------------------------ */

let lastSupabaseError: string | null = null;
const warned = new Set<string>();

function describeError(error: unknown): string {
  if (error && typeof error === "object") {
    const { code, message, details } = error as {
      code?: unknown;
      message?: unknown;
      details?: unknown;
    };
    const parts = [code, message].filter(
      (part): part is string => typeof part === "string" && part.length > 0,
    );
    if (typeof details === "string" && details.length > 0) parts.push(details);
    if (parts.length > 0) return parts.join(" | ");
  }
  return error instanceof Error ? error.message : String(error);
}

function warnOnce(kind: string, message: string): void {
  if (warned.has(kind)) return;
  warned.add(kind);
  console.warn(message);
}

function isRecordLike(value: unknown): value is StoreRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

async function supabaseGet(key: string): Promise<StoreRecord | null> {
  const db = getSupabaseAdmin();
  if (!db) return null;
  const { data, error } = await db
    .from(STORE_TABLE)
    .select("record")
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  const record = (data as { record?: unknown } | null)?.record;
  return isRecordLike(record) ? record : null;
}

async function supabaseSave(key: string, record: StoreRecord): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Klien Supabase tidak tersedia");
  const { error } = await db
    .from(STORE_TABLE)
    .upsert(
      { key, record, updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
  if (error) throw error;
}

async function supabaseDelete(key: string): Promise<boolean> {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Klien Supabase tidak tersedia");
  const { data, error } = await db
    .from(STORE_TABLE)
    .delete()
    .eq("key", key)
    .select("key");
  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}

/**
 * Jalankan operasi Supabase; bila gagal (tabel belum dibuat, jaringan putus,
 * key salah) operasi diulang di penyimpanan file agar aplikasi tetap hidup.
 * Error terakhir tetap dilaporkan lewat `tokenStore.status()` dan `/api/health`.
 */
async function withSupabase<T>(
  kind: string,
  run: () => Promise<T>,
  fallback: () => Promise<T>,
): Promise<T> {
  if (!serverConfig.hasSupabase) return fallback();
  try {
    const result = await run();
    lastSupabaseError = null;
    return result;
  } catch (error) {
    const message = describeError(error);
    lastSupabaseError = message;
    warnOnce(
      kind,
      `[store] Supabase ${kind} gagal (${message}). Sementara memakai file lokal di ${filePath()}. ` +
        "Jalankan SQL di supabase/migrations agar penyimpanan Supabase aktif.",
    );
    return fallback();
  }
}

/* ------------------------------------------------------------------ */
/* Public API                                                           */
/* ------------------------------------------------------------------ */

export const tokenStore = {
  async getRecord(key: string): Promise<StoreRecord | null> {
    return withSupabase(
      "getRecord",
      () => supabaseGet(key),
      () => fileGet(key),
    );
  },

  saveRecord(key: string, record: StoreRecord): Promise<StoreRecord> {
    return withSupabase<StoreRecord>(
      "saveRecord",
      async () => {
        await supabaseSave(key, record);
        return record;
      },
      () => fileSave(key, record),
    );
  },

  async deleteRecord(key: string): Promise<boolean> {
    return withSupabase(
      "deleteRecord",
      () => supabaseDelete(key),
      () => fileDelete(key),
    );
  },

  status(): StoreStatus {
    const configured = serverConfig.hasSupabase;
    return {
      backend: configured && lastSupabaseError === null ? "supabase" : "file",
      configured,
      table: STORE_TABLE,
      lastError: lastSupabaseError,
    };
  },
};
