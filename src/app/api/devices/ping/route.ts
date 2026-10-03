import { findDevice, registerPending, activeCredentials } from "@/lib/devices";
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
    let device = await findDevice(parsed.data.mac);
    if (!device) {
      await registerPending(parsed.data.mac);
      device = await findDevice(parsed.data.mac);
    }

    if (!device) {
      return json({ registered: false, message: "Não foi possível registrar o dispositivo" }, 500);
    }

    const credentials = activeCredentials(device);
    if (credentials) {
      return json({ registered: true, active: true, ...credentials });
    }

    return json({ registered: true, active: false });
  } catch (error) {
    console.error("devices/ping failed");
    console.error(error instanceof Error ? error.message : "unknown");
    return json({ registered: false, message: "Erro interno" }, 500);
  }
}
