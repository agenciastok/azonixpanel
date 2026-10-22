import { NextResponse } from "next/server";

import { isDnsEffectivelyActive } from "@/lib/access";
import { PLAN_LIMIT_MESSAGE, partnerCodeCanAcceptDevice } from "@/lib/plan-limit";
import { supabaseAdmin } from "@/lib/supabase";
import { firstIssue, handshakeSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function error(message: string, status: number) {
  return NextResponse.json({ status: "error", message }, { status });
}

/**
 * POST /api/v1/handshake
 * Body: { "code": "842682506", "mac": "EE:9E:C1:11:E0:BE" }
 *
 * Único endpoint público: o app de TV/mobile nunca fala direto com o Supabase.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Corpo da requisição deve ser um JSON válido.", 400);
  }

  const parsed = handshakeSchema.safeParse(body);
  if (!parsed.success) {
    return error(firstIssue(parsed.error), 400);
  }

  const { code, mac } = parsed.data;
  const supabase = supabaseAdmin();

  const { data: dns, error: dnsError } = await supabase
    .from("dns_servers")
    .select("id, dns_url, status, expires_at, limit_reached, panel_users(status, expires_at)")
    .eq("partner_code", code)
    .maybeSingle();

  if (dnsError) {
    console.error("[handshake] falha ao consultar dns_servers", dnsError);
    return error("Erro interno ao consultar o servidor.", 500);
  }

  if (!dns) {
    return error("Código de parceria inválido.", 404);
  }

  const owner = Array.isArray(dns.panel_users) ? (dns.panel_users[0] ?? null) : (dns.panel_users ?? null);
  if (!isDnsEffectivelyActive({ ...dns, panel_users: owner })) {
    return error("Esta DNS está inativa. Procure o seu revendedor.", 400);
  }

  const account = await supabase
    .from("device_macs")
    .select("parental_pin")
    .eq("mac_address", mac)
    .maybeSingle();

  if (account.error) {
    console.error("[handshake] falha ao consultar device_macs", account.error);
    return error("Erro interno ao consultar o dispositivo.", 500);
  }

  const list = await supabase
    .from("lists")
    .select("username, password")
    .eq("mac_address", mac)
    .eq("dns_id", dns.id)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (list.error) {
    console.error("[handshake] falha ao consultar lists", list.error);
    return error("Erro interno ao consultar o dispositivo.", 500);
  }

  if (!list.data) {
    try {
      const allowed = await partnerCodeCanAcceptDevice(code, mac);
      if (!allowed) {
        return NextResponse.json(
          { status: "error", message: PLAN_LIMIT_MESSAGE, limit_reached: true, dns_id: dns.id },
          { status: 403, headers: { "cache-control": "no-store" } },
        );
      }
    } catch (planError) {
      console.error("[handshake] falha ao validar o plano", planError);
      return error("Erro interno ao consultar o servidor.", 500);
    }
  }

  return NextResponse.json(
    {
      status: "success",
      dns_id: dns.id,
      dns_url: dns.dns_url,
      limit_reached: Boolean(dns.limit_reached),
      // Dispositivo ainda não liberado pelo revendedor: o app recebe a DNS,
      // mas sem credenciais, e deve exibir a tela de ativação.
      registered: Boolean(list.data),
      user_data: list.data
        ? {
            username: list.data.username,
            password: list.data.password,
            pin: account.data?.parental_pin ?? "0000",
          }
        : null,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}
