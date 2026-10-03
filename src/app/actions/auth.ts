"use server";

import { redirect } from "next/navigation";

import { checkPassword, createSession, destroySession } from "@/lib/auth";

export async function login(
  _prev: { error?: string } | undefined,
  formData: FormData,
): Promise<{ error?: string }> {
  const password = String(formData.get("password") ?? "");

  if (!checkPassword(password)) {
    return { error: "Senha incorreta." };
  }

  await createSession();
  redirect("/dashboard/dns");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}
