import "server-only";

import { supabaseAdmin } from "@/lib/supabase";
import type { Database } from "@/lib/types";

export const ACCESS_DENIED = "Dados de acesso incorretos";

type AppUserInsert = Database["public"]["Tables"]["app_users"]["Insert"];

export type LinkedDns = {
  id: number;
  dns_url: string;
  status: boolean;
};

export type DeviceRecord = {
  id: number;
  dns_id: number | null;
  mac_address: string;
  username: string;
  password: string;
  dns_servers: LinkedDns | null;
};

const DEVICE_COLUMNS = "id, dns_id, mac_address, username, password, dns_servers(id, dns_url, status)";

function asDevice(value: unknown): DeviceRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as DeviceRecord & { dns_servers?: LinkedDns | LinkedDns[] | null };
  const dns = row.dns_servers;
  return {
    id: row.id,
    dns_id: row.dns_id,
    mac_address: row.mac_address,
    username: row.username,
    password: row.password,
    dns_servers: Array.isArray(dns) ? (dns[0] ?? null) : (dns ?? null),
  };
}

export async function findDevices(mac: string): Promise<DeviceRecord[]> {
  const { data, error } = await supabaseAdmin()
    .from("app_users")
    .select(DEVICE_COLUMNS)
    .eq("mac_address", mac)
    .order("id", { ascending: true });

  if (error) throw error;
  return (data ?? [])
    .map((row) => asDevice(row))
    .filter((row): row is DeviceRecord => row != null);
}

export async function findDevice(mac: string): Promise<DeviceRecord | null> {
  const rows = await findDevices(mac);
  const active = [...rows].reverse().find((row) => activeCredentials(row));
  return active ?? rows.find((row) => row.dns_id == null) ?? rows.at(-1) ?? null;
}

export async function findDnsByCode(code: string): Promise<LinkedDns | null> {
  const { data, error } = await supabaseAdmin()
    .from("dns_servers")
    .select("id, dns_url, status")
    .eq("partner_code", code)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function registerPending(mac: string): Promise<void> {
  const row: AppUserInsert = {
    mac_address: mac,
    dns_id: null,
    username: "",
    password: "",
  };
  const { error } = await supabaseAdmin().from("app_users").insert(row);
  if (error && error.code !== "23505") throw error;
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
): Promise<{ username: string; password: string } | null> {
  const username = pickCredential(provided.username, existing?.username, mac);
  const password = pickCredential(provided.password, existing?.password, mac);
  if (!username || !password) return null;

  const rows = await findDevices(mac);
  const sameList = rows.find((row) => row.dns_id === dnsId);
  const pending = rows.find((row) => row.dns_id == null);

  if (sameList) {
    const { error } = await supabaseAdmin()
      .from("app_users")
      .update({ username, password })
      .eq("id", sameList.id);
    if (error) throw error;
    return { username, password };
  }

  if (pending && rows.length === 1) {
    const { error } = await supabaseAdmin()
      .from("app_users")
      .update({ dns_id: dnsId, username, password })
      .eq("id", pending.id);
    if (error) throw error;
    return { username, password };
  }

  const row: AppUserInsert = {
    mac_address: mac,
    dns_id: dnsId,
    username,
    password,
  };
  const { error } = await supabaseAdmin().from("app_users").insert(row);

  if (error?.code === "23505") {
    const again = await findDevices(mac);
    const match = again.find((item) => item.dns_id === dnsId);
    if (!match) throw error;
    const update = await supabaseAdmin()
      .from("app_users")
      .update({ username, password })
      .eq("id", match.id);
    if (update.error) throw update.error;
    return { username, password };
  }
  if (error) throw error;
  if (pending) {
    await supabaseAdmin().from("app_users").delete().eq("id", pending.id);
  }
  return { username, password };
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
  };
}
