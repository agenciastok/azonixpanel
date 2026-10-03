import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { env } from "@/lib/env";
import type { Database } from "@/lib/types";

let client: SupabaseClient<Database> | null = null;

/**
 * Cliente com a service_role key: ignora RLS e nunca pode chegar ao browser.
 * As tabelas têm RLS habilitado sem policies, então este é o único caminho de acesso.
 */
export function supabaseAdmin(): SupabaseClient<Database> {
  if (!client) {
    client = createClient<Database>(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
