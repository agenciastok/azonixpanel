import "server-only";

import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { env } from "@/lib/env";
import { safeEquals } from "@/lib/password";
import type { PanelRole, SessionUser } from "@/lib/types";

const COOKIE_NAME = "slimflix_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
export const ENV_ADMIN_ID = 0;

function sign(payload: string): string {
  return createHmac("sha256", env.authSecret).update(payload).digest("hex");
}

export function envAdminUser(): SessionUser {
  return {
    id: ENV_ADMIN_ID,
    role: "admin",
    email: env.adminEmail,
    name: "Administrador",
  };
}

export async function createSession(user: SessionUser): Promise<void> {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
      exp: expiresAt,
    }),
    "utf8",
  ).toString("base64url");
  const store = await cookies();

  store.set(COOKIE_NAME, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;

  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!safeEquals(signature, sign(payload))) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      id: number;
      role: PanelRole;
      email: string;
      name: string;
      exp: number;
    };
    if (!Number.isFinite(data.exp) || data.exp <= Date.now()) return null;
    if (data.role !== "admin" && data.role !== "reseller") return null;
    if (!data.email) return null;
    return { id: data.id, role: data.role, email: data.email, name: data.name };
  } catch {
    return null;
  }
}

export async function hasValidSession(): Promise<boolean> {
  return (await getSession()) != null;
}

export function isAdmin(user: SessionUser | null | undefined): boolean {
  return user?.role === "admin";
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function requireAdmin(): Promise<SessionUser> {
  const session = await requireSession();
  if (session.role !== "admin") redirect("/dashboard");
  return session;
}
