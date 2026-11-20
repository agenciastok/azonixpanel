import { json, options } from "@/lib/http";
import { env } from "@/lib/env";
import { rokuIdentity } from "@/lib/roku-register";
import { bearerToken, readRokuSession } from "@/lib/roku-session";
import { rokuRegisterStore } from "@/lib/roku-store";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  const token = bearerToken(request.headers.get("authorization"));
  const session = token ? readRokuSession(token, env.authSecret) : null;
  if (!session) {
    return json({ ok: false, message: "Sessão inválida" }, 401);
  }

  try {
    const result = await rokuIdentity(session.storageKey, rokuRegisterStore);
    return json(result.body, result.status);
  } catch (error) {
    console.error("devices/roku/identity failed");
    console.error(error instanceof Error ? error.message : "unknown");
    return json({ ok: false, message: "Erro interno" }, 500);
  }
}
