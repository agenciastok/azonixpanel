import {
  accessFields,
  activeCredentials,
  describeDeviceAccess,
  hostOf,
  type DeviceRecord,
  type LinkedDns,
} from "@/lib/device-access";
import { deriveRokuPublicCodes } from "@/lib/roku-codes";
import type { DevicePingInput } from "@/lib/validation";

export type DeviceStatus = "unknown" | "registered" | "blocked" | "invalid";

export type PingLookup = {
  findDevice(id: string): Promise<DeviceRecord | null>;
  findDevices(id: string): Promise<DeviceRecord[]>;
  registerPending(mac: string, deviceKey?: string): Promise<void>;
  updateDeviceKey(mac: string, deviceKey: string): Promise<void>;
  dnsServersByHost(): Promise<Map<string, LinkedDns>>;
};

export type PingResult = {
  status: number;
  body: Record<string, unknown>;
  writes: {
    inserted: boolean;
    updatedKey: boolean;
  };
};

const SECRET_KEYS = ["username", "password", "dns_url", "m3u_url", "lists", "parental_pin", "user_data"] as const;

export function rokuPingHasSecrets(body: Record<string, unknown>): boolean {
  return SECRET_KEYS.some((key) => {
    const value = body[key];
    if (value == null || value === false) return false;
    if (Array.isArray(value) && value.length === 0) return false;
    return true;
  });
}

function rokuStatusBody(storageKey: string, device: DeviceRecord | null, now = Date.now()): Record<string, unknown> {
  const codes = deriveRokuPublicCodes(storageKey);
  const publicCodes = {
    display_mac: codes?.displayMac ?? null,
    device_key: codes?.deviceKey ?? null,
  };

  if (!device) {
    return {
      ok: true,
      platform: "roku",
      device_status: "unknown" satisfies DeviceStatus,
      registered: false,
      blocked: false,
      access: null,
      days_remaining: null,
      valid_until: null,
      credentials_available: false,
      message: "Aparelho ainda não cadastrado.",
      ...publicCodes,
    };
  }

  const decision = describeDeviceAccess(device, now);
  const credentials = activeCredentials(device);
  const deviceStatus: DeviceStatus = decision.blocked ? "blocked" : "registered";

  return {
    ok: true,
    platform: "roku",
    device_status: deviceStatus,
    registered: true,
    blocked: decision.blocked,
    access: decision.access,
    days_remaining: decision.days_remaining,
    valid_until: decision.valid_until,
    credentials_available: Boolean(credentials) && !decision.blocked,
    message: decision.blocked
      ? "Este aparelho está bloqueado. Fale com o suporte."
      : "Aparelho identificado. Use os códigos no atendimento.",
    ...publicCodes,
  };
}

async function pingAndroid(
  lookup: PingLookup,
  mac: string,
  deviceKey: string | undefined,
): Promise<PingResult> {
  const writes = { inserted: false, updatedKey: false };
  let device = await lookup.findDevice(mac);
  if (!device) {
    await lookup.registerPending(mac, deviceKey);
    writes.inserted = true;
    device = await lookup.findDevice(mac);
  } else if (deviceKey && (device.deviceKey ?? "").trim() !== deviceKey) {
    await lookup.updateDeviceKey(mac, deviceKey);
    writes.updatedKey = true;
    device = { ...device, deviceKey };
  }

  if (!device) {
    return {
      status: 500,
      body: { registered: false, message: "Não foi possível registrar o dispositivo" },
      writes,
    };
  }

  const access = accessFields(device);
  const dnsByHost = await lookup.dnsServersByHost();
  const lists = (await lookup.findDevices(mac))
    .filter((row) => row.listId != null)
    .map((row) => {
      const matched = row.dns_id == null ? (dnsByHost.get(hostOf(row.m3uUrl)) ?? null) : null;
      const dns = row.dns_servers ?? matched;
      return {
        id: row.listId,
        username: row.username,
        password: row.password,
        dns_url: row.dns_servers?.dns_url ?? "",
        dns_id: row.dns_id,
        playlist_name: (row.playlistName ?? "").trim() || null,
        playlist_type: (row.playlistType ?? "").trim() || null,
        m3u_url: (row.m3uUrl ?? "").trim() || null,
        partner_code: (dns?.partner_code ?? "").trim() || null,
        dns_status: dns?.status ?? null,
        dns_expires_at: dns?.expires_at ?? null,
        partner_dns: matched != null,
      };
    });

  if (access.blocked) {
    return { status: 200, body: { registered: true, active: false, ...access, lists }, writes };
  }

  const credentials = activeCredentials(device);
  if (credentials) {
    return { status: 200, body: { registered: true, active: true, ...access, ...credentials, lists }, writes };
  }

  return { status: 200, body: { registered: true, active: false, ...access, lists }, writes };
}

export async function handleDevicePing(input: DevicePingInput, lookup: PingLookup, now = Date.now()): Promise<PingResult> {
  if (input.kind === "roku") {
    const storageKey = input.data.platform_device_id;
    const device = await lookup.findDevice(storageKey);
    const body = rokuStatusBody(storageKey, device, now);
    return { status: 200, body, writes: { inserted: false, updatedKey: false } };
  }

  return pingAndroid(lookup, input.data.mac, input.data.device_key);
}
