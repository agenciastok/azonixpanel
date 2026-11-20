import "server-only";

import { isDnsEffectivelyActive } from "@/lib/access";
import { isAdmin } from "@/lib/auth";
import { isPanelPlan } from "@/lib/plans";
import { deriveRokuPublicCodes } from "@/lib/roku-codes";
import { isRokuStorageKey } from "@/lib/roku-id";
import { supabaseAdmin } from "@/lib/supabase";
import type {
  AppUserWithDns,
  DashboardStats,
  DnsServer,
  DnsSummary,
  PanelPlan,
  PanelUser,
  PanelUserDns,
  SessionUser,
} from "@/lib/types";

const DNS_SELECT =
  "id, title, dns_url, partner_code, status, expires_at, created_at, owner_id, limit_reached, panel_users(id, name, email, status, expires_at)";

function oneOwner(
  value: DnsServer["panel_users"] | NonNullable<DnsServer["panel_users"]>[] | null | undefined,
): DnsServer["panel_users"] {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}

function normalizeDns(row: DnsServer): DnsServer {
  return { ...row, panel_users: oneOwner(row.panel_users) };
}

export async function listDnsServers(session: SessionUser): Promise<DnsServer[]> {
  let query = supabaseAdmin().from("dns_servers").select(DNS_SELECT).order("id", { ascending: true });
  if (!isAdmin(session)) query = query.eq("owner_id", session.id);

  const { data, error } = await query;
  if (error) throw new Error(`Falha ao carregar DNS: ${error.message}`);
  return ((data ?? []) as DnsServer[]).map(normalizeDns);
}

export async function getOwnedDnsIds(session: SessionUser): Promise<number[] | null> {
  if (isAdmin(session)) return null;
  const servers = await listDnsServers(session);
  return servers.map((server) => server.id);
}

function normalizeAccount(
  row: PanelUser & { dns_servers?: PanelUserDns | PanelUserDns[] | null },
): PanelUser {
  const dns = row.dns_servers;
  return {
    ...row,
    dns_servers: Array.isArray(dns) ? dns : dns ? [dns] : [],
  };
}

export async function listPanelUsers(): Promise<PanelUser[]> {
  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from("panel_users")
    .select(
      "id, name, email, phone, telegram, role, status, expires_at, created_at, plan, dns_servers(id, title, partner_code)",
    )
    .eq("role", "reseller")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Falha ao carregar acessos: ${error.message}`);

  const accounts = ((data ?? []) as PanelUser[]).map((row) =>
    normalizeAccount({
      ...row,
      plan: isPanelPlan(row.plan) ? row.plan : "unlimited",
    }),
  );

  const ownerIds = accounts.map((account) => account.id);
  const usage = new Map<number, number>();
  if (ownerIds.length > 0) {
    const owned = await supabase.from("dns_servers").select("id, owner_id").in("owner_id", ownerIds);
    if (owned.error) throw new Error(`Falha ao carregar DNS dos acessos: ${owned.error.message}`);
    const dnsToOwner = new Map<number, number>();
    for (const row of owned.data ?? []) {
      if (row.owner_id != null) dnsToOwner.set(row.id, row.owner_id);
    }
    const dnsIds = [...dnsToOwner.keys()];
    if (dnsIds.length > 0) {
      const lists = await supabase.from("lists").select("dns_id, mac_address").in("dns_id", dnsIds);
      if (lists.error) throw new Error(`Falha ao contar ativos: ${lists.error.message}`);
      const macsByOwner = new Map<number, Set<string>>();
      for (const row of lists.data ?? []) {
        if (row.dns_id == null) continue;
        const ownerId = dnsToOwner.get(row.dns_id);
        if (ownerId == null) continue;
        const bucket = macsByOwner.get(ownerId) ?? new Set<string>();
        bucket.add(row.mac_address);
        macsByOwner.set(ownerId, bucket);
      }
      for (const [ownerId, macs] of macsByOwner) usage.set(ownerId, macs.size);
    }
  }

  return accounts.map((account) => ({
    ...account,
    active_devices: usage.get(account.id) ?? 0,
  }));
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

function withRokuCodes(
  row: AppUserWithDns,
  storageKey: string,
  displayByKey: Map<string, string>,
): AppUserWithDns {
  if (!isRokuStorageKey(storageKey)) {
    return { ...row, display_mac: displayByKey.get(storageKey) ?? null };
  }
  const codes = deriveRokuPublicCodes(storageKey);
  return {
    ...row,
    display_mac: codes?.displayMac ?? displayByKey.get(storageKey) ?? null,
    device_key: codes?.deviceKey ?? row.device_key,
  };
}

function toUserRow(account: DeviceRow, list: ListRow | null): AppUserWithDns {
  return {
    list_id: list?.id ?? null,
    dns_id: list?.dns_id ?? null,
    mac_address: account.mac_address,
    display_mac: null,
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

export async function listAppUsers(session: SessionUser, limit = 20): Promise<AppUserWithDns[]> {
  const supabase = supabaseAdmin();
  const ownedIds = await getOwnedDnsIds(session);

  const accounts = await supabase
    .from("device_macs")
    .select("mac_address, parental_pin, device_key, expires_at, is_activated, created_at")
    .order("created_at", { ascending: false });
  if (accounts.error) throw new Error(`Falha ao carregar usuários: ${accounts.error.message}`);

  let listsQuery = supabase
    .from("lists")
    .select(
      "id, mac_address, dns_id, username, password, playlist_name, playlist_type, m3u_url, epg_url, created_at, dns_servers(id, title, partner_code, status, expires_at)",
    )
    .order("created_at", { ascending: false });
  if (ownedIds) {
    if (ownedIds.length === 0) return [];
    listsQuery = listsQuery.in("dns_id", ownedIds);
  }

  const lists = await listsQuery;
  if (lists.error) throw new Error(`Falha ao carregar listas: ${lists.error.message}`);

  const accountMacs = (accounts.data ?? []).map((row) => row.mac_address);
  const displayByKey = new Map<string, string>();
  if (accountMacs.length > 0) {
    const roku = await supabase.from("roku_devices").select("storage_key, display_mac").in("storage_key", accountMacs);
    if (roku.error) throw new Error(`Falha ao carregar códigos Roku: ${roku.error.message}`);
    for (const row of roku.data ?? []) displayByKey.set(row.storage_key, row.display_mac);
  }

  const byMac = new Map((accounts.data ?? []).map((row) => [row.mac_address, row as DeviceRow]));
  const rows: AppUserWithDns[] = [];

  for (const list of (lists.data ?? []) as ListRow[]) {
    const account = byMac.get(list.mac_address);
    if (!account) continue;
    rows.push(withRokuCodes(toUserRow(account, list), account.mac_address, displayByKey));
  }

  if (isAdmin(session)) {
    const listed = new Set(rows.map((row) => row.mac_address));
    for (const account of (accounts.data ?? []) as DeviceRow[]) {
      if (listed.has(account.mac_address)) continue;
      rows.push(withRokuCodes(toUserRow(account, null), account.mac_address, displayByKey));
    }
  }

  rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return rows.slice(0, limit);
}

export async function getDashboardStats(session: SessionUser): Promise<DashboardStats> {
  const supabase = supabaseAdmin();
  const servers = await listDnsServers(session);
  const ownedIds = isAdmin(session) ? null : servers.map((server) => server.id);

  let listsQuery = supabase.from("lists").select("id, dns_id, mac_address");
  if (ownedIds) {
    listsQuery = ownedIds.length === 0 ? listsQuery.eq("dns_id", -1) : listsQuery.in("dns_id", ownedIds);
  }
  const lists = await listsQuery;
  if (lists.error) throw new Error(`Falha ao carregar resumo: ${lists.error.message}`);

  const listRows = lists.data ?? [];
  const listsByDns = new Map<number, { lists: number; macs: Set<string> }>();
  for (const row of listRows) {
    if (row.dns_id == null) continue;
    const bucket = listsByDns.get(row.dns_id) ?? { lists: 0, macs: new Set<string>() };
    bucket.lists += 1;
    bucket.macs.add(row.mac_address);
    listsByDns.set(row.dns_id, bucket);
  }

  const dns: DnsSummary[] = servers.map((server) => {
    const bucket = listsByDns.get(server.id);
    return {
      id: server.id,
      title: server.title,
      partner_code: server.partner_code,
      status: server.status,
      effectiveActive: isDnsEffectivelyActive(server),
      expires_at: server.expires_at,
      ownerName: server.panel_users?.name ?? null,
      lists: bucket?.lists ?? 0,
      devices: bucket?.macs.size ?? 0,
    };
  });

  dns.sort((a, b) => b.devices - a.devices || a.title.localeCompare(b.title, "pt-BR"));

  let devices = 0;
  if (isAdmin(session)) {
    const macs = await supabase.from("device_macs").select("mac_address", { count: "exact", head: true });
    if (macs.error) throw new Error(`Falha ao contar dispositivos: ${macs.error.message}`);
    devices = macs.count ?? 0;
  } else {
    devices = new Set(listRows.map((row) => row.mac_address)).size;
  }

  let resellers = 0;
  let plan: PanelPlan | null = null;
  if (isAdmin(session)) {
    const accounts = await supabase.from("panel_users").select("id", { count: "exact", head: true }).eq("role", "reseller");
    if (accounts.error) throw new Error(`Falha ao contar acessos: ${accounts.error.message}`);
    resellers = accounts.count ?? 0;
  } else {
    const account = await supabase.from("panel_users").select("plan").eq("id", session.id).maybeSingle();
    if (account.error) throw new Error(`Falha ao carregar o plano: ${account.error.message}`);
    plan = isPanelPlan(account.data?.plan) ? account.data.plan : "unlimited";
  }

  const recent = await listAppUsers(session, 20);

  return {
    devices,
    lists: listRows.length,
    dnsTotal: servers.length,
    dnsActive: dns.filter((item) => item.effectiveActive).length,
    resellers,
    plan,
    planActive: isAdmin(session) ? 0 : devices,
    topDns: dns[0] ?? null,
    dns,
    recent,
  };
}
