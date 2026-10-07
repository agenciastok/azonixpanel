"use server";

import { revalidatePath } from "next/cache";

import { nextDnsRenewalDate } from "@/lib/access";
import { hasValidSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import type { ActionResult } from "@/lib/types";
import { dnsServerSchema, firstIssue } from "@/lib/validation";

async function guard(): Promise<ActionResult | null> {
  return (await hasValidSession()) ? null : { ok: false, error: "Sessão expirada. Faça login novamente." };
}

export async function createDnsServer(input: unknown): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  const parsed = dnsServerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  // partner_code é omitido de propósito: o trigger no Postgres gera os 9 dígitos
  // únicos, o que evita corrida entre dois cadastros simultâneos.
  const { error } = await supabaseAdmin().from("dns_servers").insert(parsed.data);

  if (error) return { ok: false, error: `Não foi possível cadastrar a DNS: ${error.message}` };

  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/users");
  return { ok: true };
}

export async function updateDnsServer(id: number, input: unknown): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  const parsed = dnsServerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await supabaseAdmin()
    .from("dns_servers")
    .update(parsed.data)
    .eq("id", id);

  if (error) return { ok: false, error: `Não foi possível atualizar a DNS: ${error.message}` };

  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/users");
  return { ok: true };
}

export async function renewDnsServer(id: number): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  const { data, error: loadError } = await supabaseAdmin()
    .from("dns_servers")
    .select("expires_at")
    .eq("id", id)
    .maybeSingle();

  if (loadError) return { ok: false, error: `Não foi possível renovar a DNS: ${loadError.message}` };
  if (!data) return { ok: false, error: "DNS não encontrada." };

  const { error } = await supabaseAdmin()
    .from("dns_servers")
    .update({ expires_at: nextDnsRenewalDate(data.expires_at) })
    .eq("id", id);

  if (error) return { ok: false, error: `Não foi possível renovar a DNS: ${error.message}` };

  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/users");
  return { ok: true };
}

export async function deleteDnsServer(id: number): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  // lists.dns_id é ON DELETE RESTRICT: DNS com listas vinculadas não pode ser apagada.
  const { error } = await supabaseAdmin().from("dns_servers").delete().eq("id", id);

  if (error) return { ok: false, error: `Não foi possível deletar a DNS: ${error.message}` };

  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/users");
  return { ok: true };
}
