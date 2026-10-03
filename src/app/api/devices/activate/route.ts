import { ACCESS_DENIED, findDevice, findDnsByCode, linkDevice } from "@/lib/devices";
import { json, options } from "@/lib/http";
import { deviceActivateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return options();
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, message: ACCESS_DENIED }, 400);
  }

  const parsed = deviceActivateSchema.safeParse(body);
  if (!parsed.success) {
    return json({ success: false, message: ACCESS_DENIED }, 400);
  }

  try {
    const dns = await findDnsByCode(parsed.data.code);
    if (!dns || !dns.status) {
      return json({ success: false, message: ACCESS_DENIED }, 401);
    }

    const existing = await findDevice(parsed.data.mac);
    const linked = await linkDevice(parsed.data.mac, dns.id, existing, {
      username: parsed.data.username,
      password: parsed.data.password,
    });
    if (!linked) {
      return json({ success: false, message: ACCESS_DENIED }, 401);
    }

    return json({
      success: true,
      dns_url: dns.dns_url,
      username: linked.username,
      password: linked.password,
    });
  } catch (error) {
    console.error("devices/activate failed");
    console.error(error instanceof Error ? error.message : "unknown");
    return json({ success: false, message: ACCESS_DENIED }, 500);
  }
}
