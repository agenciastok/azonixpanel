"use server";

import { revalidatePath } from "next/cache";

import { hasValidSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import type { ActionResult } from "@/lib/types";
import { appUserSchema, firstIssue } from "@/lib/validation";

const DUPLICATE_MAC = "23505";

async function guard(): Promise<ActionResult | null> {
  return (await hasValidSession()) ? null : { ok: false, error: "Sessão expirada. Faça login novamente." };
}

function describe(error: { code?: string; message: string }, fallback: string): string {
  if (error.code === DUPLICATE_MAC) {
    return "Este endereço MAC já está vinculado a esta DNS.";
  }
  return `${fallback}: ${error.message}`;
}

export async function createAppUser(input: unknown): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  const parsed = appUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await supabaseAdmin().from("app_users").insert(parsed.data);

  if (error) return { ok: false, error: describe(error, "Não foi possível cadastrar o usuário") };

  revalidatePath("/dashboard/users");
  return { ok: true };
}

export async function updateAppUser(id: number, input: unknown): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  const parsed = appUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { error } = await supabaseAdmin().from("app_users").update(parsed.data).eq("id", id);

  if (error) return { ok: false, error: describe(error, "Não foi possível atualizar o usuário") };

  revalidatePath("/dashboard/users");
  return { ok: true };
}

export async function deleteAppUser(id: number): Promise<ActionResult> {
  const denied = await guard();
  if (denied) return denied;

  const { error } = await supabaseAdmin().from("app_users").delete().eq("id", id);

  if (error) return { ok: false, error: `Não foi possível deletar o usuário: ${error.message}` };

  revalidatePath("/dashboard/users");
  return { ok: true };
}
