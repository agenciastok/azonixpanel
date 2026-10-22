"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { supabaseAdmin } from "@/lib/supabase";
import type { ActionResult } from "@/lib/types";
import {
  firstIssue,
  resellerAccountSchema,
  resellerAccountUpdateSchema,
  resellerDnsSchema,
} from "@/lib/validation";

const DUPLICATE = "23505";

function refreshAccounts() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/accounts");
  revalidatePath("/dashboard/users");
}

export async function createResellerAccount(input: unknown): Promise<ActionResult> {
  await requireAdmin();

  const parsed = resellerAccountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const data = parsed.data;
  const supabase = supabaseAdmin();

  const created = await supabase
    .from("panel_users")
    .insert({
      name: data.name,
      email: data.email,
      password_hash: hashPassword(data.password),
      phone: data.phone,
      telegram: data.telegram,
      role: "reseller",
      status: true,
      plan: data.plan,
      expires_at: data.expires_at,
    })
    .select("id")
    .single();

  if (created.error) {
    if (created.error.code === DUPLICATE) {
      return { ok: false, error: "Já existe um acesso com este e-mail." };
    }
    return { ok: false, error: `Não foi possível criar o acesso: ${created.error.message}` };
  }

  const dns = await supabase.from("dns_servers").insert(
    data.dns.map((item) => ({
      title: item.title,
      dns_url: item.dns_url,
      status: true,
      expires_at: data.expires_at,
      owner_id: created.data.id,
    })),
  );

  if (dns.error) {
    await supabase.from("panel_users").delete().eq("id", created.data.id);
    return { ok: false, error: `Não foi possível cadastrar a DNS: ${dns.error.message}` };
  }

  refreshAccounts();
  return { ok: true };
}

export async function addDnsToReseller(ownerId: number, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(ownerId) || ownerId <= 0) return { ok: false, error: "Acesso inválido." };

  const parsed = resellerDnsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const supabase = supabaseAdmin();
  const owner = await supabase
    .from("panel_users")
    .select("id, expires_at")
    .eq("id", ownerId)
    .eq("role", "reseller")
    .maybeSingle();

  if (owner.error) return { ok: false, error: `Não foi possível localizar o acesso: ${owner.error.message}` };
  if (!owner.data) return { ok: false, error: "Acesso não encontrado." };

  const dns = await supabase.from("dns_servers").insert({
    title: parsed.data.title,
    dns_url: parsed.data.dns_url,
    status: true,
    expires_at: owner.data.expires_at,
    owner_id: owner.data.id,
  });

  if (dns.error) return { ok: false, error: `Não foi possível cadastrar a DNS: ${dns.error.message}` };

  refreshAccounts();
  return { ok: true };
}

export async function updateResellerAccount(id: number, input: unknown): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Acesso inválido." };

  const parsed = resellerAccountUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const data = parsed.data;
  const supabase = supabaseAdmin();
  const existing = await supabase
    .from("panel_users")
    .select("id")
    .eq("id", id)
    .eq("role", "reseller")
    .maybeSingle();

  if (existing.error) return { ok: false, error: `Não foi possível atualizar o acesso: ${existing.error.message}` };
  if (!existing.data) return { ok: false, error: "Acesso não encontrado." };

  const updated = await supabase
    .from("panel_users")
    .update({
      name: data.name,
      email: data.email,
      phone: data.phone,
      telegram: data.telegram,
      plan: data.plan,
      expires_at: data.expires_at,
      ...(data.password ? { password_hash: hashPassword(data.password) } : {}),
    })
    .eq("id", id)
    .eq("role", "reseller");

  if (updated.error) {
    if (updated.error.code === DUPLICATE) {
      return { ok: false, error: "Já existe um acesso com este e-mail." };
    }
    return { ok: false, error: `Não foi possível atualizar o acesso: ${updated.error.message}` };
  }

  const dns = await supabase.from("dns_servers").update({ expires_at: data.expires_at }).eq("owner_id", id);
  if (dns.error) return { ok: false, error: `Acesso salvo, mas a DNS não atualizou o vencimento: ${dns.error.message}` };

  refreshAccounts();
  return { ok: true };
}

export async function setResellerStatus(id: number, status: boolean): Promise<ActionResult> {
  await requireAdmin();

  const { error } = await supabaseAdmin().from("panel_users").update({ status }).eq("id", id).eq("role", "reseller");
  if (error) return { ok: false, error: `Não foi possível atualizar o acesso: ${error.message}` };

  refreshAccounts();
  return { ok: true };
}

export async function deleteResellerAccount(id: number): Promise<ActionResult> {
  await requireAdmin();
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Acesso inválido." };

  const supabase = supabaseAdmin();
  const existing = await supabase
    .from("panel_users")
    .select("id")
    .eq("id", id)
    .eq("role", "reseller")
    .maybeSingle();

  if (existing.error) return { ok: false, error: `Não foi possível excluir o acesso: ${existing.error.message}` };
  if (!existing.data) return { ok: false, error: "Acesso não encontrado." };

  const released = await supabase.from("dns_servers").update({ owner_id: null }).eq("owner_id", id);
  if (released.error) {
    return { ok: false, error: `Não foi possível desvincular as DNS: ${released.error.message}` };
  }

  const removed = await supabase.from("panel_users").delete().eq("id", id).eq("role", "reseller");
  if (removed.error) return { ok: false, error: `Não foi possível excluir o acesso: ${removed.error.message}` };

  refreshAccounts();
  return { ok: true };
}
