"use server";

import { revalidatePath } from "next/cache";

import { nextDnsRenewalDate } from "@/lib/access";
import { getSession, isAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import type { ActionResult } from "@/lib/types";
import { dnsServerEditSchema, dnsServerSchema, firstIssue } from "@/lib/validation";

async function guard(): Promise<ActionResult | null> {
  return (await getSession()) ? null : { ok: false, error: "Sessão expirada. Faça login novamente." };
}

function deny(message: string): ActionResult {
  return { ok: false, error: message };
}

export async function createDnsServer(input: unknown): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;
  const session = await getSession();
  if (!isAdmin(session)) return deny("Somente o administrador pode cadastrar DNS. Fale com o suporte.");

  const parsed = dnsServerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await supabaseAdmin().from("dns_servers").insert(parsed.data);
  if (error) return { ok: false, error: `Não foi possível cadastrar a DNS: ${error.message}` };

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/accounts");
  return { ok: true };
}

export async function updateDnsServer(id: number, input: unknown): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;
  const session = await getSession();
  if (!session) return deny("Sessão expirada. Faça login novamente.");

  if (!isAdmin(session)) {
    const parsed = dnsServerEditSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
    const { data, error } = await supabaseAdmin()
      .from("dns_servers")
      .update(parsed.data)
      .eq("id", id)
      .eq("owner_id", session.id)
      .select("id");
    if (error) return { ok: false, error: `Não foi possível atualizar a DNS: ${error.message}` };
    if ((data ?? []).length === 0) return deny("DNS não encontrada.");
  } else {
    const parsed = dnsServerSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
    const { error } = await supabaseAdmin().from("dns_servers").update(parsed.data).eq("id", id);
    if (error) return { ok: false, error: `Não foi possível atualizar a DNS: ${error.message}` };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/accounts");
  return { ok: true };
}

export async function renewDnsServer(id: number): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;
  const session = await getSession();
  if (!isAdmin(session)) return deny("Somente o administrador pode renovar DNS. Fale com o suporte.");

  const { data, error: loadError } = await supabaseAdmin()
    .from("dns_servers")
    .select("expires_at")
    .eq("id", id)
    .maybeSingle();

  if (loadError) return { ok: false, error: `Não foi possível renovar a DNS: ${loadError.message}` };
  if (!data) return { ok: false, error: "DNS não encontrada." };

  const { error } = await supabaseAdmin()
    .from("dns_servers")
    .update({ expires_at: nextDnsRenewalDate(data.expires_at), status: true })
    .eq("id", id);

  if (error) return { ok: false, error: `Não foi possível renovar a DNS: ${error.message}` };

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/accounts");
  return { ok: true };
}

export async function deleteDnsServer(id: number): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;
  const session = await getSession();
  if (!isAdmin(session)) return deny("Somente o administrador pode excluir DNS. Fale com o suporte.");

  const { error } = await supabaseAdmin().from("dns_servers").delete().eq("id", id);
  if (error) return { ok: false, error: `Não foi possível deletar a DNS: ${error.message}` };

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/users");
  revalidatePath("/dashboard/accounts");
  return { ok: true };
}
