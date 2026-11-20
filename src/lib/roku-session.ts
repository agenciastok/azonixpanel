import { createHmac, timingSafeEqual } from "node:crypto";

const PREFIX = "roku1";
export const ROKU_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export type RokuSession = {
  storageKey: string;
  exp: number;
};

function sign(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function equals(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function issueRokuSession(storageKey: string, secret: string, now = Date.now()): { token: string; exp: number } {
  const exp = now + ROKU_SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ k: storageKey, p: "roku", exp }), "utf8").toString("base64url");
  return { token: `${PREFIX}.${payload}.${sign(secret, payload)}`, exp };
}

export function readRokuSession(token: string, secret: string, now = Date.now()): RokuSession | null {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX) return null;
  const [, payload, signature] = parts;
  if (!payload || !signature || !equals(signature, sign(secret, payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { k?: string; p?: string; exp?: number };
    if (data.p !== "roku" || typeof data.k !== "string" || !Number.isFinite(data.exp) || (data.exp ?? 0) <= now) {
      return null;
    }
    return { storageKey: data.k, exp: data.exp as number };
  } catch {
    return null;
  }
}

export function bearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)/i.exec(header.trim());
  return match?.[1] ?? null;
}
