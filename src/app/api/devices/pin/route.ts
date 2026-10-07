import { updateParentalPin } from "@/lib/devices";
import { json, options } from "@/lib/http";
import { devicePinSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, message: "JSON inválido" }, 400);
  }

  const parsed = devicePinSchema.safeParse(body);
  if (!parsed.success) {
    return json({ success: false, message: "Código pin inválido" }, 400);
  }

  try {
    const updated = await updateParentalPin(parsed.data.mac, parsed.data.pin);
    if (!updated) {
      return json({ success: false, message: "Dispositivo não encontrado" }, 404);
    }
    return json({ success: true });
  } catch (error) {
    console.error("devices/pin failed");
    console.error(error instanceof Error ? error.message : "unknown");
    return json({ success: false, message: "Erro interno" }, 500);
  }
}
