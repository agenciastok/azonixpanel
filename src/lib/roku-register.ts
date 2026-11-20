import { describeDeviceAccess, isDevicePlaceholder, type DeviceRecord, type LinkedDns } from "@/lib/device-access";
import { deriveRokuPublicCodes, type RokuPublicCodes } from "@/lib/roku-codes";
import { isRokuStorageKey, rokuStorageKey } from "@/lib/roku-id";
import { issueRokuSession } from "@/lib/roku-session";

export type { RokuPublicCodes };

export class RokuMacCollisionError extends Error {
  readonly displayMac: string;

  constructor(displayMac: string) {
    super("MAC virtual colide com outro cadastro.");
    this.name = "RokuMacCollisionError";
    this.displayMac = displayMac;
  }
}

export type RokuRegisterStore = {
  findDevice(storageKey: string): Promise<DeviceRecord | null>;
  findDnsByCode(code: string): Promise<LinkedDns | null>;
  codeLoginDecision(dns: LinkedDns, storageKey: string): Promise<"ok" | "inactive" | "limit">;
  findRokuByStorageKey(storageKey: string): Promise<RokuPublicCodes | null>;
  findRokuByDisplayMac(mac: string): Promise<RokuPublicCodes | null>;
  insertDeviceMac(row: { storageKey: string; deviceKey: string }): Promise<void>;
  insertRokuMap(row: RokuPublicCodes & { deviceModel?: string; appVersion?: string }): Promise<void>;
  linkDevice(
    storageKey: string,
    dnsId: number,
    existing: DeviceRecord | null,
    provided: { username?: string; password?: string },
  ): Promise<{ username: string; password: string } | null>;
};

const SECRET_FIELDS = ["username", "password", "dns_url", "m3u_url", "lists", "parental_pin", "user_data"] as const;

export function rokuPublicBodyHasSecrets(body: Record<string, unknown>): boolean {
  return SECRET_FIELDS.some((key) => body[key] != null && body[key] !== false);
}

function pickUsable(provided: string | undefined, stored: string | undefined, storageKey: string): string {
  const fromUser = provided?.trim() ?? "";
  if (fromUser && !isDevicePlaceholder(fromUser, storageKey)) return fromUser;
  const fromDb = stored?.trim() ?? "";
  if (fromDb && !isDevicePlaceholder(fromDb, storageKey)) return fromDb;
  return "";
}

export type RokuRegisterInput = {
  platformDeviceId: string;
  code: string;
  username?: string;
  password?: string;
  deviceModel?: string;
  appVersion?: string;
};

export type RokuRegisterResult = {
  status: number;
  body: Record<string, unknown>;
  wrote: boolean;
};

function publicStatus(device: DeviceRecord | null, codes: RokuPublicCodes, now: number): Record<string, unknown> {
  const decision = device ? describeDeviceAccess(device, now) : null;
  const blocked = Boolean(decision?.blocked);
  const registered = Boolean(device);
  return {
    ok: true,
    platform: "roku",
    device_status: !device ? "unknown" : blocked ? "blocked" : "registered",
    registered,
    blocked,
    access: decision?.access ?? null,
    days_remaining: decision?.days_remaining ?? null,
    valid_until: decision?.valid_until ?? null,
    display_mac: codes.displayMac,
    device_key: codes.deviceKey,
    message: !device
      ? "Aparelho ainda não cadastrado."
      : blocked
        ? "Este aparelho está bloqueado. Fale com o suporte."
        : "Aparelho identificado. Use os códigos no atendimento.",
  };
}

async function assertMacAvailable(
  store: Pick<RokuRegisterStore, "findDevice" | "findRokuByDisplayMac">,
  codes: RokuPublicCodes,
): Promise<RokuRegisterResult | null> {
  const mapped = await store.findRokuByDisplayMac(codes.displayMac);
  if (mapped && mapped.storageKey !== codes.storageKey) {
    return {
      status: 409,
      body: { ok: false, message: "MAC virtual colide com outro cadastro. Fale com o suporte." },
      wrote: false,
    };
  }
  const taken = await store.findDevice(codes.displayMac);
  if (taken) {
    return {
      status: 409,
      body: { ok: false, message: "MAC virtual colide com outro cadastro. Fale com o suporte." },
      wrote: false,
    };
  }
  return null;
}

export async function registerRokuDevice(
  input: RokuRegisterInput,
  store: RokuRegisterStore,
  options: { writesEnabled: boolean; authSecret: string; now?: number },
): Promise<RokuRegisterResult> {
  if (!options.writesEnabled) {
    return { status: 503, body: { ok: false, message: "Cadastro Roku não está habilitado neste ambiente." }, wrote: false };
  }

  const storageKey = isRokuStorageKey(input.platformDeviceId)
    ? input.platformDeviceId
    : rokuStorageKey(input.platformDeviceId);
  const codes = storageKey ? deriveRokuPublicCodes(storageKey) : null;
  if (!storageKey || !isRokuStorageKey(storageKey) || !codes) {
    return { status: 400, body: { ok: false, device_status: "invalid", message: "Identificador Roku inválido" }, wrote: false };
  }

  const dns = await store.findDnsByCode(input.code);
  if (!dns) {
    return { status: 401, body: { ok: false, message: "Dados de acesso incorretos" }, wrote: false };
  }

  const decision = await store.codeLoginDecision(dns, storageKey);
  if (decision === "inactive") {
    return { status: 401, body: { ok: false, message: "Dados de acesso incorretos" }, wrote: false };
  }
  if (decision === "limit") {
    return {
      status: 403,
      body: { ok: false, message: "O limite de aparelhos desta lista foi atingido.", limit_reached: true },
      wrote: false,
    };
  }

  const existingDevice = await store.findDevice(storageKey);
  const existingMap = await store.findRokuByStorageKey(storageKey);
  const username = pickUsable(input.username, existingDevice?.username, storageKey);
  const password = pickUsable(input.password, existingDevice?.password, storageKey);
  if (!username || !password) {
    return { status: 401, body: { ok: false, message: "Dados de acesso incorretos" }, wrote: false };
  }

  const collision = await assertMacAvailable(store, codes);
  if (collision) return collision;

  let wrote = false;
  if (!existingDevice) {
    await store.insertDeviceMac({ storageKey, deviceKey: codes.deviceKey });
    wrote = true;
  }

  const linked = await store.linkDevice(storageKey, dns.id, existingDevice, { username, password });
  if (!linked) {
    return { status: 401, body: { ok: false, message: "Dados de acesso incorretos" }, wrote: false };
  }

  if (!existingMap) {
    try {
      await store.insertRokuMap({ ...codes, deviceModel: input.deviceModel, appVersion: input.appVersion });
      wrote = true;
    } catch (error) {
      if (error instanceof RokuMacCollisionError) {
        return {
          status: 409,
          body: { ok: false, message: "MAC virtual colide com outro cadastro. Fale com o suporte." },
          wrote: false,
        };
      }
      throw error;
    }
  }

  const device = (await store.findDevice(storageKey)) ?? existingDevice;
  const now = options.now ?? Date.now();
  const session = issueRokuSession(storageKey, options.authSecret, now);
  const body = {
    ...publicStatus(device, codes, now),
    session_token: session.token,
    session_expires_at: new Date(session.exp).toISOString(),
  };
  return { status: 200, body, wrote };
}

export async function rokuIdentity(
  storageKey: string,
  store: Pick<RokuRegisterStore, "findDevice">,
  now = Date.now(),
): Promise<RokuRegisterResult> {
  if (!isRokuStorageKey(storageKey)) {
    return { status: 401, body: { ok: false, message: "Sessão inválida" }, wrote: false };
  }
  const codes = deriveRokuPublicCodes(storageKey);
  if (!codes) {
    return { status: 401, body: { ok: false, message: "Sessão inválida" }, wrote: false };
  }
  const device = await store.findDevice(storageKey);
  if (!device) {
    return { status: 404, body: { ok: false, device_status: "unknown", message: "Aparelho ainda não cadastrado." }, wrote: false };
  }
  return { status: 200, body: publicStatus(device, codes, now), wrote: false };
}

export function identityDoesNotIssueSession(body: Record<string, unknown>): boolean {
  return body.session_token == null;
}
