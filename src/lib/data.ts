import "server-only";

import { supabaseAdmin } from "@/lib/supabase";
import type { AppUserWithDns, DnsServer } from "@/lib/types";

export async function listDnsServers(): Promise<DnsServer[]> {
  const { data, error } = await supabaseAdmin()
    .from("dns_servers")
    .select("*")
    .order("id", { ascending: true });

  if (error) throw new Error(`Falha ao carregar DNS: ${error.message}`);
  return data ?? [];
}

export async function listAppUsers(): Promise<AppUserWithDns[]> {
  const { data, error } = await supabaseAdmin()
    .from("app_users")
    .select("*, dns_servers(id, title, partner_code, status, expires_at)")
    .order("id", { ascending: true });

  if (error) throw new Error(`Falha ao carregar usuários: ${error.message}`);
  return (data ?? []) as unknown as AppUserWithDns[];
}
