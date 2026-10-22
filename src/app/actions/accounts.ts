"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { supabaseAdmin } from "@/lib/supabase";
import type { ActionResult } from "@/lib/types";
import { firstIssue, resellerAccountSchema } from "@/lib/validation";

const DUPLICATE = "23505";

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

  const dns = await supabase.from("dns_servers").insert({
    title: data.dns_title,
    dns_url: data.dns_url,
    status: true,
    expires_at: data.expires_at,
    owner_id: created.data.id,
  });

  if (dns.error) {
    await supabase.from("panel_users").delete().eq("id", created.data.id);
    return { ok: false, error: `Não foi possível cadastrar a DNS: ${dns.error.message}` };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/dns");
  revalidatePath("/dashboard/accounts");
  return { ok: true };
}

export async function setResellerStatus(id: number, status: boolean): Promise<ActionResult> {
  await requireAdmin();

  const { error } = await supabaseAdmin().from("panel_users").update({ status }).eq("id", id).eq("role", "reseller");
  if (error) return { ok: false, error: `Não foi possível atualizar o acesso: ${error.message}` };

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/accounts");
  revalidatePath("/dashboard/dns");
  return { ok: true };
}
