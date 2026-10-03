import { NextResponse } from "next/server";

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
    .select("id, dns_url, status")
    .eq("partner_code", code)
    .maybeSingle();

  if (dnsError) {
    console.error("[handshake] falha ao consultar dns_servers", dnsError);
    return error("Erro interno ao consultar o servidor.", 500);
  }

  if (!dns) {
    return error("Código de parceria inválido.", 404);
  }

  if (!dns.status) {
    return error("Esta DNS está inativa. Procure o seu revendedor.", 400);
  }

  const { data: user, error: userError } = await supabase
    .from("app_users")
    .select("username, password, parental_pin")
    .eq("dns_id", dns.id)
    .eq("mac_address", mac)
    .maybeSingle();

  if (userError) {
    console.error("[handshake] falha ao consultar app_users", userError);
    return error("Erro interno ao consultar o dispositivo.", 500);
  }

  return NextResponse.json(
    {
      status: "success",
      dns_id: dns.id,
      dns_url: dns.dns_url,
      // Dispositivo ainda não liberado pelo revendedor: o app recebe a DNS,
      // mas sem credenciais, e deve exibir a tela de ativação.
      registered: Boolean(user),
      user_data: user
        ? {
            username: user.username,
            password: user.password,
            pin: user.parental_pin,
          }
        : null,
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}
