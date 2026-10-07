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

type DeviceRow = {
  mac_address: string;
  parental_pin: string;
  device_key: string | null;
  expires_at: string | null;
  is_activated: boolean;
  created_at: string;
};

type ListRow = {
  id: number;
  mac_address: string;
  dns_id: number | null;
  username: string;
  password: string;
  playlist_name: string | null;
  playlist_type: string | null;
  m3u_url: string | null;
  epg_url: string | null;
  created_at: string;
  dns_servers: AppUserWithDns["dns_servers"] | NonNullable<AppUserWithDns["dns_servers"]>[] | null;
};

function oneDns(value: ListRow["dns_servers"]): AppUserWithDns["dns_servers"] {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

function toUserRow(account: DeviceRow, list: ListRow | null): AppUserWithDns {
  return {
    list_id: list?.id ?? null,
    dns_id: list?.dns_id ?? null,
    mac_address: account.mac_address,
    device_key: account.device_key,
    username: list?.username ?? "",
    password: list?.password ?? "",
    playlist_name: list?.playlist_name ?? null,
    playlist_type: list?.playlist_type ?? null,
    m3u_url: list?.m3u_url ?? null,
    epg_url: list?.epg_url ?? null,
    parental_pin: account.parental_pin,
    expires_at: account.expires_at,
    is_activated: account.is_activated,
    created_at: list?.created_at ?? account.created_at,
    dns_servers: list ? oneDns(list.dns_servers) : null,
  };
}

export async function listAppUsers(): Promise<AppUserWithDns[]> {
  const supabase = supabaseAdmin();
  const accounts = await supabase
    .from("device_macs")
    .select("mac_address, parental_pin, device_key, expires_at, is_activated, created_at")
    .order("created_at", { ascending: true });
  if (accounts.error) throw new Error(`Falha ao carregar usuários: ${accounts.error.message}`);

  const lists = await supabase
    .from("lists")
    .select(
      "id, mac_address, dns_id, username, password, playlist_name, playlist_type, m3u_url, epg_url, created_at, dns_servers(id, title, partner_code, status, expires_at)",
    )
    .order("id", { ascending: true });
  if (lists.error) throw new Error(`Falha ao carregar listas: ${lists.error.message}`);

  const byMac = new Map<string, ListRow[]>();
  for (const list of (lists.data ?? []) as ListRow[]) {
    const bucket = byMac.get(list.mac_address) ?? [];
    bucket.push(list);
    byMac.set(list.mac_address, bucket);
  }

  const rows: AppUserWithDns[] = [];
  for (const account of (accounts.data ?? []) as DeviceRow[]) {
    const owned = byMac.get(account.mac_address) ?? [];
    if (owned.length === 0) {
      rows.push(toUserRow(account, null));
      continue;
    }
    for (const list of owned) rows.push(toUserRow(account, list));
  }

  return rows;
}
