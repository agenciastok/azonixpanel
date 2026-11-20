import { json, options } from "@/lib/http";
import { env } from "@/lib/env";
import { registerRokuDevice } from "@/lib/roku-register";
import { rokuRegisterStore } from "@/lib/roku-store";
import { rokuRegisterSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return options();
}

const attempts = new Map<string, number[]>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function limited(key: string, now = Date.now()): boolean {
  const recent = (attempts.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) {
    attempts.set(key, recent);
    return true;
  }
  recent.push(now);
  attempts.set(key, recent);
  return false;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, message: "JSON inválido" }, 400);
  }

  const parsed = rokuRegisterSchema.safeParse(body);
  if (!parsed.success) {
    return json({ ok: false, device_status: "invalid", message: "Dados de acesso incorretos" }, 400);
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (limited(`${ip}:${parsed.data.platform_device_id}`)) {
    return json({ ok: false, message: "Muitas tentativas. Aguarde e tente de novo." }, 429);
  }

  try {
    const result = await registerRokuDevice(
      {
        platformDeviceId: parsed.data.platform_device_id,
        code: parsed.data.code,
        username: parsed.data.username,
        password: parsed.data.password,
        deviceModel: parsed.data.device_model,
        appVersion: parsed.data.app_version,
      },
      rokuRegisterStore,
      { writesEnabled: env.rokuWritesEnabled, authSecret: env.authSecret },
    );
    return json(result.body, result.status);
  } catch (error) {
    console.error("devices/roku/register failed");
    console.error(error instanceof Error ? error.message : "unknown");
    return json({ ok: false, message: "Erro interno" }, 500);
  }
}
