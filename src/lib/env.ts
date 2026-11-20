import "server-only";

import { resolveAppUrl } from "@/lib/site";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Variável de ambiente ausente: ${name}. Copie .env.example para .env.local e preencha os valores.`,
    );
  }
  return value;
}

export const env = {
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL");
  },
  get supabaseServiceRoleKey() {
    return required("SUPABASE_SERVICE_ROLE_KEY");
  },
  get adminEmail() {
    return (process.env.ADMIN_EMAIL ?? "admin@slimplay.com").trim().toLowerCase();
  },
  get adminPassword() {
    return required("ADMIN_PASSWORD");
  },
  get authSecret() {
    return required("AUTH_SECRET");
  },
  get appUrl() {
    return resolveAppUrl();
  },
  /** Writes de cadastro Roku. Falso no Preview compartilhado com produção. */
  get rokuWritesEnabled() {
    return process.env.ROKU_WRITES_ENABLED === "true";
  },
};
