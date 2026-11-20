import { z } from "zod";

import { PANEL_PLAN_VALUES } from "@/lib/plans";
import { rokuStorageKey } from "@/lib/roku-id";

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

const rokuChannelClientIdSchema = z
  .string()
  .trim()
  .transform((value) => rokuStorageKey(value))
  .refine((value): value is string => value != null, "Identificador Roku inválido");

export const androidPingSchema = z.object({
  platform: z.literal("android").optional(),
  mac: deviceIdSchema,
  device_key: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, "Chave do dispositivo inválida")
    .optional(),
});

export const rokuPingSchema = z.object({
  platform: z.literal("roku"),
  platform_device_id: rokuChannelClientIdSchema,
  device_model: z.string().trim().max(80).optional(),
  app_version: z.string().trim().max(40).optional(),
});

/** @deprecated Use parseDevicePing. Mantido para o contrato Android legado. */
export const devicePingSchema = androidPingSchema;

export type AndroidPingInput = z.infer<typeof androidPingSchema>;
export type RokuPingInput = z.infer<typeof rokuPingSchema>;
export type DevicePingInput =
  | { kind: "android"; data: AndroidPingInput }
  | { kind: "roku"; data: RokuPingInput };

export function parseDevicePing(body: unknown): { ok: true; value: DevicePingInput } | { ok: false; error: string } {
  if (body && typeof body === "object" && "platform" in body && (body as { platform?: unknown }).platform === "roku") {
    const parsed = rokuPingSchema.safeParse(body);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
    return { ok: true, value: { kind: "roku", data: parsed.data } };
  }
  const parsed = androidPingSchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: "Identificador do dispositivo inválido" };
  return { ok: true, value: { kind: "android", data: parsed.data } };
}

export const deviceDeleteListSchema = z.object({
  mac: deviceIdSchema,
  list_id: z.coerce.number().int().positive().optional(),
  username: z.string().trim().max(120).optional(),
  dns_url: z.string().trim().max(2000).optional(),
  m3u_url: z.string().trim().max(4000).optional(),
});

export const devicePinSchema = z.object({
  mac: deviceIdSchema,
  pin: z.string().trim().regex(/^[0-9]{4}$/, "PIN deve conter 4 dígitos"),
});

/** Aceita string ou número. 9 dígitos antigos viram os 6 primeiros, como no banco. */
function partnerCodeInput(message: string) {
  return z
    .coerce.string()
    .trim()
    .transform((value) => value.replace(/\D/g, ""))
    .refine((value) => value.length === 6 || value.length === 9, message)
    .transform((value) => value.slice(0, 6));
}

export const deviceActivateSchema = z.object({
  mac: deviceIdSchema,
  code: partnerCodeInput("Dados de acesso incorretos"),
  username: optionalCredential,
  password: optionalCredential,
});

export const rokuRegisterSchema = z.object({
  platform: z.literal("roku"),
  platform_device_id: rokuChannelClientIdSchema,
  code: partnerCodeInput("Dados de acesso incorretos"),
  username: optionalCredential,
  password: optionalCredential,
  device_model: z.string().trim().max(80).optional(),
  app_version: z.string().trim().max(40).optional(),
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
  owner_id: z.union([z.literal(""), z.null(), z.undefined(), z.coerce.number().int().positive()]).transform((value) =>
    value === "" || value == null ? null : value,
  ),
});

export const dnsServerEditSchema = z.object({
  title: z.string().trim().min(2, "Título precisa ter ao menos 2 caracteres").max(120),
  dns_url: z
    .string()
    .trim()
    .max(255)
    .regex(/^https?:\/\/.+/i, "Endereço DNS deve começar com http:// ou https://"),
});

const optionalText = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    const trimmed = value == null ? "" : String(value).trim();
    return trimmed ? trimmed : null;
  });

export const resellerDnsSchema = z.object({
  title: z.string().trim().min(2, "Título da DNS precisa ter ao menos 2 caracteres").max(120),
  dns_url: z
    .string()
    .trim()
    .max(255)
    .regex(/^https?:\/\/.+/i, "Endereço DNS deve começar com http:// ou https://"),
});

export const resellerAccountSchema = z.object({
  name: z.string().trim().min(2, "Nome precisa ter ao menos 2 caracteres").max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um e-mail válido")
    .max(180),
  password: z.string().min(8, "Senha precisa ter ao menos 8 caracteres").max(120),
  phone: optionalText,
  telegram: optionalText,
  dns: z.array(resellerDnsSchema).min(1, "Cadastre ao menos uma DNS").max(20, "Limite de 20 DNS por cadastro"),
  plan: z.enum(PANEL_PLAN_VALUES, { error: "Selecione um plano." }),
  expires_at: optionalDate,
});

export const resellerAccountUpdateSchema = z.object({
  name: z.string().trim().min(2, "Nome precisa ter ao menos 2 caracteres").max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um e-mail válido")
    .max(180),
  password: z
    .string()
    .optional()
    .transform((value) => (value ?? "").trim())
    .refine((value) => value === "" || value.length >= 8, "Senha precisa ter ao menos 8 caracteres")
    .refine((value) => value.length <= 120, "Senha pode ter no máximo 120 caracteres")
    .transform((value) => (value === "" ? undefined : value)),
  phone: optionalText,
  telegram: optionalText,
  plan: z.enum(PANEL_PLAN_VALUES, { error: "Selecione um plano." }),
  expires_at: optionalDate,
});

export const appUserSchema = z
  .object({
    dns_id: z.union([z.literal(""), z.null(), z.undefined(), z.coerce.number().int().positive()]).transform((value) =>
      value === "" || value == null ? null : value,
    ),
    mac_address: macAddressSchema,
    device_key: z
      .union([z.string(), z.null(), z.undefined()])
      .transform((value) => (value == null ? "" : String(value).trim()))
      .refine((value) => value === "" || /^[0-9]{6}$/.test(value), "Device key deve conter 6 dígitos")
      .transform((value) => (value ? value : null)),
    username: z.string().trim().max(120).default(""),
    password: z.string().trim().max(120).default(""),
    playlist_name: optionalText,
    playlist_type: optionalText,
    m3u_url: optionalText,
    epg_url: optionalText,
    parental_pin: z
      .string()
      .trim()
      .regex(/^[0-9]{4,8}$/, "PIN deve conter de 4 a 8 dígitos")
      .default("0000"),
    expires_at: optionalDate,
    is_activated: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    const xtream = data.dns_id != null && data.username.length > 0 && data.password.length > 0;
    const m3u = Boolean(data.m3u_url);
    if (!xtream && !m3u) {
      ctx.addIssue({
        code: "custom",
        message: "Informe DNS + usuário + senha, ou uma URL M3U.",
      });
    }
  });

export const handshakeSchema = z.object({
  code: partnerCodeInput("code deve conter exatamente 6 dígitos"),
  mac: macAddressSchema,
});

export type DnsServerInput = z.infer<typeof dnsServerSchema>;
export type DnsServerEditInput = z.infer<typeof dnsServerEditSchema>;
export type ResellerAccountInput = z.infer<typeof resellerAccountSchema>;
export type AppUserInput = z.infer<typeof appUserSchema>;

/** Primeira mensagem de erro de um safeParse, pronta para exibir no formulário. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos";
}
