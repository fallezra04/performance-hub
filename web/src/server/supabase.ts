import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverConfig } from "./config";

/** Tabel JSONB serbaguna untuk data sisi server (token OAuth, dsb). */
export const STORE_TABLE = "app_store";

let adminClient: SupabaseClient | null = null;

/**
 * Klien Supabase dengan secret key. Hanya dipakai di route handler server.
 * Secret key melewati Row Level Security, sedangkan publishable key tidak.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!serverConfig.hasSupabase) return null;
  if (!adminClient) {
    adminClient = createClient(
      serverConfig.supabaseUrl,
      serverConfig.supabaseSecretKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          headers: { "x-application-name": "performance-hub" },
        },
      },
    );
  }
  return adminClient;
}

export interface SupabaseHealth {
  configured: boolean;
  reachable: boolean;
  status?: number;
  error?: string;
}

/** Ping ringan ke PostgREST untuk memastikan URL + secret key valid. */
export async function checkSupabaseConnection(
  timeoutMs = 4_000,
): Promise<SupabaseHealth> {
  if (!serverConfig.hasSupabase) {
    return {
      configured: false,
      reachable: false,
      error: "SUPABASE_URL / SUPABASE_SECRET_KEY belum diisi",
    };
  }

  try {
    const response = await fetch(`${serverConfig.supabaseUrl}/rest/v1/`, {
      headers: {
        apikey: serverConfig.supabaseSecretKey,
        Authorization: `Bearer ${serverConfig.supabaseSecretKey}`,
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    return {
      configured: true,
      reachable: response.ok,
      status: response.status,
      error: response.ok ? undefined : `HTTP ${response.status}`,
    };
  } catch (error) {
    return {
      configured: true,
      reachable: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
