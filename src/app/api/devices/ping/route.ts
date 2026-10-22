import { findDevice, findDevices, registerPending, updateDeviceKey, activeCredentials, accessFields, dnsServersByHost, hostOf } from "@/lib/devices";
import { json, options } from "@/lib/http";
import { devicePingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ registered: false, message: "JSON inválido" }, 400);
  }

  const parsed = devicePingSchema.safeParse(body);
  if (!parsed.success) {
    return json({ registered: false, message: "Identificador do dispositivo inválido" }, 400);
  }

  try {
    const deviceKey = parsed.data.device_key;
    let device = await findDevice(parsed.data.mac);
    if (!device) {
      await registerPending(parsed.data.mac, deviceKey);
      device = await findDevice(parsed.data.mac);
    } else if (deviceKey && (device.deviceKey ?? "").trim() !== deviceKey) {
      await updateDeviceKey(parsed.data.mac, deviceKey);
      device = { ...device, deviceKey };
    }

    if (!device) {
      return json({ registered: false, message: "Não foi possível registrar o dispositivo" }, 500);
    }

    const access = accessFields(device);
    const dnsByHost = await dnsServersByHost();
    const lists = (await findDevices(parsed.data.mac))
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
      return json({ registered: true, active: false, ...access, lists });
    }

    const credentials = activeCredentials(device);
    if (credentials) {
      return json({ registered: true, active: true, ...access, ...credentials, lists });
    }

    return json({ registered: true, active: false, ...access, lists });
  } catch (error) {
    console.error("devices/ping failed");
    console.error(error instanceof Error ? error.message : "unknown");
    return json({ registered: false, message: "Erro interno" }, 500);
  }
}
