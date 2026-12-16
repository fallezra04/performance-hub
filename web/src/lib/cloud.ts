"use client";

import { createClient } from "@/lib/supabase/client";
import { isSupabaseAuthConfigured } from "@/lib/supabase/config";
import { normalizeAppData } from "./data";
import type { AppData } from "./types";

/**
 * Sinkronisasi data latihan untuk pengguna yang login.
 *
 * Satu baris `public.user_app_data` per akun berisi seluruh AppData.
 * RLS memastikan user hanya bisa membaca/menulis barisnya sendiri, jadi
 * browser boleh memakai publishable key. Tamu tidak memakai modul ini.
 */

const TABLE = "user_app_data";

export type CloudState = "local" | "loading" | "saving" | "saved" | "error";

export interface CloudSnapshot {
  data: AppData;
  updatedAt: string;
}

export function cloudAvailable(): boolean {
  return isSupabaseAuthConfigured();
}

export function friendlyCloudError(raw: unknown): string {
  const text = raw instanceof Error ? raw.message : String(raw ?? "");
  const lower = text.toLowerCase();

  if (
    lower.includes("could not find the table") ||
    lower.includes("pgrst205") ||
    (lower.includes("relation") && lower.includes("does not exist"))
  ) {
    return "Tabel cloud belum dibuat. Jalankan migrasi supabase/migrations/20261214000000_user_app_data.sql di project Supabase.";
  }
  if (
    lower.includes("row-level security") ||
    lower.includes("permission denied") ||
    lower.includes("401") ||
    lower.includes("403")
  ) {
    return "Akses cloud ditolak. Coba keluar lalu masuk lagi dengan akunmu.";
  }
  if (lower.includes("jwt") || lower.includes("session")) {
    return "Sesi login kedaluwarsa. Muat ulang halaman lalu masuk lagi.";
  }
  if (lower.includes("fetch") || lower.includes("network")) {
    return "Tidak bisa menghubungi Supabase. Data tetap tersimpan di perangkat ini dan akan dicoba lagi.";
  }

  return text || "Sinkronisasi cloud gagal.";
}

export async function fetchCloudData(
  userId: string,
): Promise<CloudSnapshot | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from(TABLE)
    .select("data, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const row = data as { data?: unknown; updated_at?: unknown };
  return {
    data: normalizeAppData(row.data),
    updatedAt:
      typeof row.updated_at === "string"
        ? row.updated_at
        : new Date().toISOString(),
  };
}

export async function saveCloudData(
  userId: string,
  data: AppData,
): Promise<string> {
  const supabase = createClient();
  const { data: row, error } = await supabase
    .from(TABLE)
    .upsert({ user_id: userId, data }, { onConflict: "user_id" })
    .select("updated_at")
    .single();
  if (error) throw error;

  const updatedAt = (row as { updated_at?: unknown } | null)?.updated_at;
  return typeof updatedAt === "string"
    ? updatedAt
    : new Date().toISOString();
}

export async function deleteCloudData(userId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from(TABLE).delete().eq("user_id", userId);
  if (error) throw error;
}
