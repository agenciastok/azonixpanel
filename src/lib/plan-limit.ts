import "server-only";

import { supabaseAdmin } from "@/lib/supabase";

/** true se o MAC ja usa o codigo ou se o plano do dono ainda tem vaga. */
export async function partnerCodeCanAcceptDevice(code: string, mac: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().rpc("partner_code_can_accept_device", {
    p_code: code,
    p_mac: mac,
  });
  if (error) throw new Error(`Falha ao validar o plano: ${error.message}`);
  return data === true;
}

export const PLAN_LIMIT_MESSAGE =
  "Limite de aparelhos deste plano foi atingido. Troque o plano no painel para liberar novos logins.";
