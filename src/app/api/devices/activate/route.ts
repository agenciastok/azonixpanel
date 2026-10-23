import { ACCESS_DENIED, codeLoginDecision, findDevice, findDnsByCode, linkDevice } from "@/lib/devices";
import { json, options } from "@/lib/http";
import { PLAN_LIMIT_MESSAGE } from "@/lib/plan-limit";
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
    if (!dns) {
      return json({ success: false, message: ACCESS_DENIED }, 401);
    }

    const decision = await codeLoginDecision(dns, parsed.data.mac);
    if (decision === "inactive") {
      return json({ success: false, message: ACCESS_DENIED }, 401);
    }
    if (decision === "limit") {
      return json({ success: false, message: PLAN_LIMIT_MESSAGE, limit_reached: true }, 403);
    }

    const existing = await findDevice(parsed.data.mac);

    const linked = await linkDevice(parsed.data.mac, dns.id, existing, {
      username: parsed.data.username,
      password: parsed.data.password,
    });
    if (!linked) {
      return json({ success: false, message: ACCESS_DENIED }, 401);
    }

    const updated = await findDnsByCode(parsed.data.code);

    return json({
      success: true,
      dns_url: dns.dns_url,
      username: linked.username,
      password: linked.password,
      playlist_name: linked.playlist_name,
      partner_code: (dns.partner_code ?? "").trim() || null,
      limit_reached: Boolean(updated?.limit_reached ?? dns.limit_reached),
    });
  } catch (error) {
    console.error("devices/activate failed");
    console.error(error instanceof Error ? error.message : "unknown");
    return json({ success: false, message: ACCESS_DENIED }, 500);
  }
}
