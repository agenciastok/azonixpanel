import { deleteDeviceList } from "@/lib/devices";
import { json, options } from "@/lib/http";
import { deviceDeleteListSchema } from "@/lib/validation";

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

  const parsed = deviceDeleteListSchema.safeParse(body);
  if (!parsed.success) {
    return json({ success: false, message: "Dados de acesso incorretos" }, 400);
  }

  try {
    const removed = await deleteDeviceList(parsed.data.mac, {
      listId: parsed.data.list_id,
      username: parsed.data.username,
      dnsUrl: parsed.data.dns_url,
      m3uUrl: parsed.data.m3u_url,
    });
    if (!removed) {
      return json({ success: false, message: "Lista não encontrada" }, 404);
    }
    return json({ success: true });
  } catch (error) {
    console.error("devices/lists/delete failed");
    console.error(error instanceof Error ? error.message : "unknown");
    return json({ success: false, message: "Erro interno" }, 500);
  }
}
