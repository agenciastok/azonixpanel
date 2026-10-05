import type { AppUserWithDns, DnsServer } from "@/lib/types";

/** Cliente de parceiro: MAC vinculado a uma DNS com partner_code e status ativo. */
export function isPartnerClient(user: AppUserWithDns): boolean {
  const code = user.dns_servers?.partner_code;
  return Boolean(user.dns_id && code && user.dns_servers?.status);
}

/**
 * Acesso direto (sem partner_code):
 * - is_activated = false e expires_at no passado → bloqueado
 * - is_activated = false e expires_at nulo → bloqueia 7 dias após created_at
 * Cliente de parceiro ativo não entra nessa regra de 7 dias.
 */
export function isAppAccessValid(user: AppUserWithDns, now = new Date()): boolean {
  if (isPartnerClient(user)) return true;

  if (user.is_activated) {
    return !user.expires_at || new Date(user.expires_at) >= now;
  }

  if (user.expires_at) {
    return new Date(user.expires_at) >= now;
  }

  const trialEnd = new Date(user.created_at);
  trialEnd.setUTCDate(trialEnd.getUTCDate() + 7);
  return trialEnd >= now;
}

export function isDnsSubscriptionValid(server: Pick<DnsServer, "expires_at" | "status">, now = new Date()): boolean {
  if (!server.status) return false;
  if (!server.expires_at) return true;
  return new Date(server.expires_at) >= now;
}

export function toDateInput(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function fromDateInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(`${trimmed}T23:59:59.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

/** Renova a mensalidade: +30 dias a partir do vencimento vigente, ou de hoje se já venceu. */
export function nextDnsRenewalDate(expiresAt: string | null | undefined, now = new Date()): string {
  const current = expiresAt ? new Date(expiresAt) : null;
  const base =
    current && !Number.isNaN(current.getTime()) && current > now ? current : now;
  const renewed = new Date(base);
  renewed.setUTCDate(renewed.getUTCDate() + 30);
  renewed.setUTCHours(23, 59, 59, 0);
  return renewed.toISOString();
}
