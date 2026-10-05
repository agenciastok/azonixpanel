import { z } from "zod";

const MAC_SEPARATED = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i;
const MAC_HEX = /^[0-9a-f]{12}$/i;
const DEVICE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Aceita AA:BB:CC:DD:EE:FF, AA-BB-..., ou 12 dígitos hex sem separador. */
export const macAddressSchema = z
  .string()
  .trim()
  .min(1, "Endereço MAC é obrigatório")
  .refine(
    (value) => MAC_SEPARATED.test(value) || MAC_HEX.test(value),
    "Endereço MAC inválido. Use o formato AA:BB:CC:DD:EE:FF",
  )
  .transform(normalizeMac);

/**
 * Identificador enviado pelo app: MAC de hardware ou UUID persistente
 * usado quando o Android não expõe o endereço físico.
 */
export const deviceIdSchema = z
  .string()
  .trim()
  .min(1, "Identificador do dispositivo é obrigatório")
  .max(64)
  .refine(
    (value) => MAC_SEPARATED.test(value) || MAC_HEX.test(value) || DEVICE_UUID.test(value),
    "Identificador do dispositivo inválido",
  )
  .transform((value) => normalizeMac(value));

const optionalCredential = z
  .string()
  .trim()
  .max(120)
  .optional()
  .transform((value) => (value ? value : undefined));

export const devicePingSchema = z.object({
  mac: deviceIdSchema,
});

export const deviceActivateSchema = z.object({
  mac: deviceIdSchema,
  code: z.string().trim().regex(/^[0-9]{9}$/, "Dados de acesso incorretos"),
  username: optionalCredential,
  password: optionalCredential,
});

/**
 * Normaliza para `XX:XX:XX:XX:XX:XX`.
 * Um UUID contribui com os primeiros 12 caracteres hexadecimais.
 */
export function normalizeMac(value: string): string {
  const hex = value.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
  if (hex.length < 12) return value.trim().toUpperCase();
  return hex.slice(0, 12).match(/.{2}/g)!.join(":");
}

const optionalDate = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (value == null) return null;
    const trimmed = String(value).trim();
    if (!trimmed) return null;
    const date = trimmed.includes("T") ? new Date(trimmed) : new Date(`${trimmed}T23:59:59.000Z`);
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString();
  });

export const dnsServerSchema = z.object({
  title: z.string().trim().min(2, "Título precisa ter ao menos 2 caracteres").max(120),
  dns_url: z
    .string()
    .trim()
    .max(255)
    .regex(/^https?:\/\/.+/i, "Endereço DNS deve começar com http:// ou https://"),
  status: z.boolean().default(true),
  expires_at: optionalDate,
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
  expires_at: optionalDate,
  is_activated: z.boolean().default(false),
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
