import fs from "node:fs/promises";
import path from "node:path";
import { serverConfig } from "./config";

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

export const tokenStore = {
  async getRecord(key: string): Promise<StoreRecord | null> {
    const data = await readAll();
    return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
  },

  saveRecord(key: string, record: StoreRecord): Promise<StoreRecord> {
    return mutate((data) => {
      data[key] = record;
      return record;
    });
  },

  deleteRecord(key: string): Promise<boolean> {
    return mutate((data) => {
      const existed = Object.prototype.hasOwnProperty.call(data, key);
      delete data[key];
      return existed;
    });
  },
};
