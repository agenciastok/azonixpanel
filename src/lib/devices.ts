import "server-only";

import { supabaseAdmin } from "@/lib/supabase";

export const ACCESS_DENIED = "Dados de acesso incorretos";

export type LinkedDns = {
  id: number;
  dns_url: string;
  status: boolean;
  partner_code?: string | null;
  expires_at?: string | null;
  limit_reached?: boolean;
  panel_users?: { status?: boolean | null; expires_at?: string | null } | null;
};

export type DeviceRecord = {
  listId: number | null;
  dns_id: number | null;
  mac_address: string;
  username: string;
  password: string;
  playlistName?: string | null;
  playlistType?: string | null;
  m3uUrl?: string | null;
  parental_pin?: string | null;
  deviceKey?: string | null;
  is_activated?: boolean | null;
  expires_at?: string | null;
  created_at?: string | null;
  dns_servers: LinkedDns | null;
};

const TRIAL_MS = 7 * 24 * 60 * 60 * 1000;

function timeOf(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function isExpired(value: string | null | undefined, now: number): boolean {
  const time = timeOf(value);
  return time != null && now > time;
}

export type AccessKind = "trial" | "partner" | "activated" | "expired";

export type AccessDecision = {
  blocked: boolean;
  access: AccessKind;
  days_remaining: number | null;
  valid_until: string | null;
};

/**
 * DNS inativo ou vencido bloqueia.
 * Parceiro ativo libera sem teste e sem validade do app.
 * expires_at nulo nunca é licença ilimitada: sem ativação e sem DNS, vale só o teste de 7 dias.
 */
export function describeDeviceAccess(device: DeviceRecord, now = Date.now()): AccessDecision {
  const dns = device.dns_servers;
  if (device.dns_id != null) {
    if (!dns || dns.status === false || isExpired(dns.expires_at, now)) {
      return { blocked: true, access: "expired", days_remaining: null, valid_until: null };
    }
    const owner = Array.isArray(dns.panel_users) ? dns.panel_users[0] : dns.panel_users;
    if (owner?.status === false || isExpired(owner?.expires_at, now)) {
      return { blocked: true, access: "expired", days_remaining: null, valid_until: null };
    }
    if ((dns.partner_code ?? "").trim()) {
      return { blocked: false, access: "partner", days_remaining: null, valid_until: null };
    }
  }

  const licenseEnd = timeOf(device.expires_at);
  if (device.is_activated === true && licenseEnd != null && now <= licenseEnd) {
    return {
      blocked: false,
      access: "activated",
      days_remaining: null,
      valid_until: device.expires_at ?? null,
    };
  }

  const created = timeOf(device.created_at);
  if (created != null && now - created <= TRIAL_MS) {
    const left = created + TRIAL_MS - now;
    const days = left <= 0 ? 0 : Math.ceil(left / (24 * 60 * 60 * 1000));
    return { blocked: false, access: "trial", days_remaining: days, valid_until: null };
  }

  return { blocked: true, access: "expired", days_remaining: null, valid_until: null };
}

export function evaluateDeviceAccess(device: DeviceRecord, now = Date.now()): boolean {
  return !describeDeviceAccess(device, now).blocked;
}

export function accessFields(device: DeviceRecord, now = Date.now()) {
  const decision = describeDeviceAccess(device, now);
  return {
    blocked: decision.blocked,
    access: decision.access,
    days_remaining: decision.days_remaining,
    valid_until: decision.valid_until,
    is_activated: device.is_activated === true,
    expires_at: device.expires_at ?? null,
    created_at: device.created_at ?? null,
    dns_id: device.dns_id,
    dns_status: device.dns_servers?.status ?? null,
    dns_expires_at: device.dns_servers?.expires_at ?? null,
    partner_code: device.dns_servers?.partner_code ?? null,
    parental_pin: (device.parental_pin ?? "").trim() || "0000",
  };
}

export async function updateParentalPin(mac: string, pin: string): Promise<boolean> {
  const rows = await findDevices(mac);
  if (rows.length === 0) return false;
  const { data, error } = await supabaseAdmin()
    .from("device_macs")
    .update({ parental_pin: pin })
    .eq("mac_address", mac)
    .select("mac_address");
  if (error) throw error;
  return (data ?? []).length > 0;
}

type AccountRow = {
  mac_address: string;
  parental_pin: string;
  device_key: string | null;
  is_activated: boolean;
  expires_at: string | null;
  created_at: string;
};

type ListQueryRow = {
  id: number;
  dns_id: number | null;
  username: string;
  password: string;
  playlist_name: string | null;
  playlist_type: string | null;
  m3u_url: string | null;
  dns_servers: LinkedDns | LinkedDns[] | null;
};

function oneDns(value: LinkedDns | LinkedDns[] | null): LinkedDns | null {
  const dns = Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
  if (!dns) return null;
  const owner = Array.isArray(dns.panel_users) ? (dns.panel_users[0] ?? null) : (dns.panel_users ?? null);
  return { ...dns, panel_users: owner };
}

/** Host da URL da lista ou da DNS, sem porta, caminho ou usuário. */
export function hostOf(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `http://${raw}`;
  try {
    return new URL(withScheme).hostname.replace(/\.$/, "").toLowerCase();
  } catch {
    return "";
  }
}

/** DNS parceiras indexadas pelo host, para listas M3U e Xtream sem dns_id. */
export async function dnsServersByHost(): Promise<Map<string, LinkedDns>> {
  const { data, error } = await supabaseAdmin()
    .from("dns_servers")
    .select("id, dns_url, status, partner_code, expires_at");
  if (error) throw error;
  const index = new Map<string, LinkedDns>();
  for (const row of (data ?? []) as LinkedDns[]) {
    const host = hostOf(row.dns_url);
    if (!host) continue;
    const current = index.get(host);
    if (!current || (row.status && !current.status)) index.set(host, row);
  }
  return index;
}

/** Primeira abertura: grava o MAC e a chave de 6 dígitos. O teste conta a partir deste created_at. */
export async function registerPending(mac: string, deviceKey?: string): Promise<void> {
  const key = normalizeDeviceKey(deviceKey);
  const row: { mac_address: string; device_key?: string } = { mac_address: mac };
  if (key) row.device_key = key;
  const { error } = await supabaseAdmin().from("device_macs").insert(row);
  if (error?.code === "23505") {
    if (key) await updateDeviceKey(mac, key);
    return;
  }
  if (error) throw error;
}

function normalizeDeviceKey(value: string | null | undefined): string {
  const key = (value ?? "").trim();
  return /^[0-9]{6}$/.test(key) ? key : "";
}

/** Grava a chave do aparelho quando ela ainda não está igual no cadastro. */
export async function updateDeviceKey(mac: string, deviceKey: string): Promise<void> {
  const key = normalizeDeviceKey(deviceKey);
  if (!key) return;
  const current = await supabaseAdmin()
    .from("device_macs")
    .select("device_key")
    .eq("mac_address", mac)
    .maybeSingle();
  if (current.error) throw current.error;
  if (!current.data) return;
  const stored = (current.data.device_key ?? "").trim();
  if (stored === key) return;
  const { error } = await supabaseAdmin()
    .from("device_macs")
    .update({ device_key: key })
    .eq("mac_address", mac);
  if (error) throw error;
}

export async function findDevices(mac: string): Promise<DeviceRecord[]> {
  const supabase = supabaseAdmin();
  const account = await supabase
    .from("device_macs")
    .select("mac_address, parental_pin, device_key, is_activated, expires_at, created_at")
    .eq("mac_address", mac)
    .maybeSingle();
  if (account.error) throw account.error;
  if (!account.data) return [];

  const lists = await supabase
    .from("lists")
    .select("id, dns_id, username, password, playlist_name, playlist_type, m3u_url, dns_servers(id, dns_url, status, partner_code, expires_at, panel_users(status, expires_at))")
    .eq("mac_address", mac)
    .order("id", { ascending: true });
  if (lists.error) throw lists.error;

  const base = account.data as AccountRow;
  const rows = (lists.data ?? []) as ListQueryRow[];
  if (rows.length === 0) {
    return [
      {
        listId: null,
        dns_id: null,
        mac_address: base.mac_address,
        username: "",
        password: "",
        playlistName: null,
        playlistType: null,
        m3uUrl: null,
        parental_pin: base.parental_pin,
        deviceKey: base.device_key,
        is_activated: base.is_activated,
        expires_at: base.expires_at,
        created_at: base.created_at,
        dns_servers: null,
      },
    ];
  }

  return rows.map((row) => ({
    listId: row.id,
    dns_id: row.dns_id,
    mac_address: base.mac_address,
    username: row.username,
    password: row.password,
    playlistName: row.playlist_name,
    playlistType: row.playlist_type,
    m3uUrl: row.m3u_url,
    parental_pin: base.parental_pin,
    deviceKey: base.device_key,
    is_activated: base.is_activated,
    expires_at: base.expires_at,
    created_at: base.created_at,
    dns_servers: oneDns(row.dns_servers),
  }));
}

export async function findDevice(mac: string): Promise<DeviceRecord | null> {
  const rows = await findDevices(mac);
  const active = [...rows].reverse().find((row) => activeCredentials(row));
  return active ?? rows.find((row) => row.dns_id == null) ?? rows.at(-1) ?? null;
}

export async function findDnsByCode(code: string): Promise<LinkedDns | null> {
  const normalized = code.replace(/\D/g, "").slice(0, 6);
  const { data, error } = await supabaseAdmin()
    .from("dns_servers")
    .select("id, dns_url, status, partner_code, expires_at, limit_reached")
    .eq("partner_code", normalized)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Este MAC já tem lista nesta DNS, então o limite não tira o acesso. */
export async function macAlreadyOnDns(mac: string, dnsId: number): Promise<boolean> {
  const { data, error } = await supabaseAdmin()
    .from("lists")
    .select("id")
    .eq("mac_address", mac)
    .eq("dns_id", dnsId)
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

/**
 * Login com código, usuário e senha.
 * status false (ou DNS vencida) recusa todo mundo.
 * limit_reached true recusa só aparelho que ainda não entrou nesta DNS.
 */
export async function codeLoginDecision(
  dns: LinkedDns,
  mac: string,
): Promise<"ok" | "inactive" | "limit"> {
  const expiry = dns.expires_at ? Date.parse(dns.expires_at) : NaN;
  const expired = !Number.isNaN(expiry) && Date.now() > expiry;
  if (!dns.status || expired) return "inactive";
  if (!dns.limit_reached) return "ok";
  return (await macAlreadyOnDns(mac, dns.id)) ? "ok" : "limit";
}

function hexBody(value: string): string {
  return value.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
}

/** Credencial que é o próprio aparelho, ou um UUID, não serve para o Xtream. */
export function isDevicePlaceholder(value: string, mac: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return true;
  }
  const left = hexBody(trimmed);
  const right = hexBody(mac);
  return left.length >= 12 && right.length >= 12 && left.slice(0, 12) === right.slice(0, 12);
}

function pickCredential(provided: string | undefined, stored: string | undefined, mac: string): string {
  const fromUser = provided?.trim() ?? "";
  if (fromUser && !isDevicePlaceholder(fromUser, mac)) return fromUser;
  const fromDb = stored?.trim() ?? "";
  if (fromDb && !isDevicePlaceholder(fromDb, mac)) return fromDb;
  return "";
}

export async function linkDevice(
  mac: string,
  dnsId: number,
  existing: DeviceRecord | null,
  provided: { username?: string; password?: string },
): Promise<{ username: string; password: string; playlist_name: string | null } | null> {
  const username = pickCredential(provided.username, existing?.username, mac);
  const password = pickCredential(provided.password, existing?.password, mac);
  if (!username || !password) return null;

  await registerPending(mac);

  const rows = await findDevices(mac);
  const sameList = rows.find(
    (row) => row.listId != null && row.dns_id === dnsId && row.username === username,
  );

  if (sameList?.listId) {
    const { error } = await supabaseAdmin()
      .from("lists")
      .update({ username, password })
      .eq("id", sameList.listId);
    if (error) throw error;
    return { username, password, playlist_name: sameList.playlistName ?? null };
  }

  const { error } = await supabaseAdmin().from("lists").insert({
    mac_address: mac,
    dns_id: dnsId,
    username,
    password,
  });

  if (error?.code === "23505") {
    const again = await findDevices(mac);
    const match = again.find((item) => item.dns_id === dnsId && item.username === username);
    if (!match?.listId) throw error;
    const update = await supabaseAdmin()
      .from("lists")
      .update({ password })
      .eq("id", match.listId);
    if (update.error) throw update.error;
    return { username, password, playlist_name: match.playlistName ?? null };
  }
  if (error) throw error;
  return { username, password, playlist_name: null };
}

export function activeCredentials(device: DeviceRecord) {
  const dns = device.dns_servers;
  const username = device.username.trim();
  const password = device.password.trim();
  if (!device.dns_id || !dns?.status || !dns.dns_url) return null;
  if (isDevicePlaceholder(username, device.mac_address) || isDevicePlaceholder(password, device.mac_address)) {
    return null;
  }
  return {
    dns_url: dns.dns_url,
    username,
    password,
    playlist_name: (device.playlistName ?? "").trim() || null,
    partner_code: (dns.partner_code ?? "").trim() || null,
  };
}

function sameAddress(left: string, right: string): boolean {
  return left.trim().replace(/\/+$/, "").toLowerCase() === right.trim().replace(/\/+$/, "").toLowerCase();
}

/** Apaga uma lista deste MAC. O cadastro do aparelho permanece. */
export async function deleteDeviceList(
  mac: string,
  target: { listId?: number; username?: string; dnsUrl?: string; m3uUrl?: string },
): Promise<boolean> {
  let id = target.listId ?? 0;
  if (!id) {
    const wantedUrl = (target.m3uUrl ?? "").trim();
    const wantedUser = (target.username ?? "").trim();
    const wantedDns = (target.dnsUrl ?? "").trim();
    const matches = (await findDevices(mac)).filter((row) => {
      if (row.listId == null) return false;
      if (wantedUrl && (row.m3uUrl ?? "").trim() === wantedUrl) return true;
      if (!wantedUrl && wantedUser && row.username === wantedUser) {
        const dns = row.dns_servers?.dns_url ?? row.m3uUrl ?? "";
        return !wantedDns || sameAddress(dns, wantedDns);
      }
      return false;
    });
    if (matches.length !== 1 || matches[0].listId == null) return false;
    id = matches[0].listId;
  }

  const { data, error } = await supabaseAdmin()
    .from("lists")
    .delete()
    .eq("id", id)
    .eq("mac_address", mac)
    .select("id");
  if (error) throw error;
  return (data ?? []).length > 0;
}
