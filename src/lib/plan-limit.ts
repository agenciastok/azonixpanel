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
  "O limite de aparelhos desta lista foi atingido.";
