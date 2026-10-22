"use server";

import { redirect } from "next/navigation";

import { createSession, destroySession, envAdminUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { isTimestampActive } from "@/lib/access";
import { safeEquals, verifyPassword } from "@/lib/password";
import { supabaseAdmin } from "@/lib/supabase";

export async function login(
  _prev: { error?: string } | undefined,
  formData: FormData,
): Promise<{ error?: string }> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Informe e-mail e senha." };
  }

  try {
    if (safeEquals(email, env.adminEmail) && safeEquals(password, env.adminPassword)) {
      await createSession(envAdminUser());
      redirect("/dashboard");
    }

    const { data, error } = await supabaseAdmin()
      .from("panel_users")
      .select("id, name, email, password_hash, role, status, expires_at")
      .eq("email", email)
      .maybeSingle();

    if (error) {
      console.error("[login] falha ao consultar panel_users", error);
      return { error: "Não foi possível entrar. Tente novamente." };
    }

    if (!data || !verifyPassword(password, data.password_hash)) {
      return { error: "E-mail ou senha incorretos." };
    }

    if (!data.status || !isTimestampActive(data.expires_at)) {
      return { error: "Acesso vencido ou inativo. Fale com o suporte." };
    }

    await createSession({
      id: data.id,
      role: data.role,
      email: data.email,
      name: data.name,
    });
  } catch (error) {
    const digest = typeof error === "object" && error && "digest" in error ? String((error as { digest?: string }).digest) : "";
    if (digest.startsWith("NEXT_REDIRECT")) throw error;
    console.error("[login] falha inesperada", error);
    return { error: "Não foi possível entrar. Tente novamente." };
  }

  redirect("/dashboard");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}
