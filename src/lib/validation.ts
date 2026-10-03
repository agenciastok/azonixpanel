import { z } from "zod";

/** Aceita AA:BB:CC:DD:EE:FF, AA-BB-..., ou 12 dígitos hex sem separador. */
export const macAddressSchema = z
  .string()
  .trim()
  .min(1, "Endereço MAC é obrigatório")
  .refine(
    (value) => /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(value) || /^[0-9a-f]{12}$/i.test(value),
    "Endereço MAC inválido. Use o formato AA:BB:CC:DD:EE:FF",
  )
  .transform(normalizeMac);

/** Normaliza para maiúsculas com `:` — mesmo formato aplicado pelo trigger no banco. */
export function normalizeMac(value: string): string {
  const hex = value.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
  if (hex.length !== 12) return value.trim().toUpperCase();
  return hex.match(/.{2}/g)!.join(":");
}

export const dnsServerSchema = z.object({
  title: z.string().trim().min(2, "Título precisa ter ao menos 2 caracteres").max(120),
  dns_url: z
    .string()
    .trim()
    .max(255)
    .regex(/^https?:\/\/.+/i, "Endereço DNS deve começar com http:// ou https://"),
  status: z.boolean().default(true),
});

export const appUserSchema = z.object({
  dns_id: z.coerce.number().int().positive("Selecione uma DNS"),
  mac_address: macAddressSchema,
  username: z.string().trim().min(1, "Usuário é obrigatório").max(120),
  password: z.string().trim().min(1, "Senha é obrigatória").max(120),
  parental_pin: z
    .string()
    .trim()
    .regex(/^[0-9]{4,8}$/, "PIN deve conter de 4 a 8 dígitos")
    .default("0000"),
});

export const handshakeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{9}$/, "code deve conter exatamente 9 dígitos"),
  mac: macAddressSchema,
});

export type DnsServerInput = z.infer<typeof dnsServerSchema>;
export type AppUserInput = z.infer<typeof appUserSchema>;

/** Primeira mensagem de erro de um safeParse, pronta para exibir no formulário. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos";
}
