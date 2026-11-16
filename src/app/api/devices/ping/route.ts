import { handleDevicePing } from "@/lib/device-ping";
import {
  dnsServersByHost,
  findDevice,
  findDevices,
  registerPending,
  updateDeviceKey,
} from "@/lib/devices";
import { json, options } from "@/lib/http";
import { parseDevicePing } from "@/lib/validation";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return options();
}

const lookup = {
  findDevice,
  findDevices,
  registerPending,
  updateDeviceKey,
  dnsServersByHost,
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ registered: false, message: "JSON inválido" }, 400);
  }

  const parsed = parseDevicePing(body);
  if (!parsed.ok) {
    if (body && typeof body === "object" && "platform" in body && (body as { platform?: unknown }).platform === "roku") {
      return json({ ok: false, platform: "roku", device_status: "invalid", message: parsed.error }, 400);
    }
    return json({ registered: false, message: "Identificador do dispositivo inválido" }, 400);
  }

  try {
    const pingLookup = parsed.value.kind === "roku" ? { ...lookup, registerPending: async () => undefined, updateDeviceKey: async () => undefined } : lookup;
    const result = await handleDevicePing(parsed.value, pingLookup);
    return json(result.body, result.status);
  } catch (error) {
    console.error("devices/ping failed");
    console.error(error instanceof Error ? error.message : "unknown");
    return json({ registered: false, message: "Erro interno" }, 500);
  }
}
