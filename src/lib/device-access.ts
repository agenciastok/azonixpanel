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
