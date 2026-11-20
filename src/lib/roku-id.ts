/**
 * GetChannelClientId() devolve um identificador alfanumérico de 32 caracteres.
 * Não é GetRandomUUID() (UUID 36 chars com hífens).
 *
 * Chave interna: `roku:<id-32-minusculo>` = 37 chars, cabe em varchar(64).
 */
export const ROKU_ID_PREFIX = "roku:";
export const ROKU_STORAGE_KEY_MAX = 64;
export const ROKU_CHANNEL_CLIENT_ID_LENGTH = 32;
const ROKU_ID_32 = /^[0-9a-z]{32}$/;
const UUID_WITH_HYPHENS =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ZERO_ID = "0".repeat(ROKU_CHANNEL_CLIENT_ID_LENGTH);
const ANDROID_MAC = /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/;

export function normalizeRokuChannelClientId(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed || trimmed.startsWith(ROKU_ID_PREFIX)) return null;

  let id = trimmed;
  if (UUID_WITH_HYPHENS.test(id)) {
    id = id.replace(/-/g, "");
  }

  if (!ROKU_ID_32.test(id)) return null;
  if (id === ZERO_ID) return null;
  return id;
}

export function rokuStorageKey(channelClientId: string): string | null {
  const id = normalizeRokuChannelClientId(channelClientId);
  if (!id) return null;
  const key = `${ROKU_ID_PREFIX}${id}`;
  if (key.length > ROKU_STORAGE_KEY_MAX) return null;
  return key;
}

export function isRokuStorageKey(value: string | null | undefined): value is string {
  if (!value || !value.startsWith(ROKU_ID_PREFIX) || value.length > ROKU_STORAGE_KEY_MAX) return false;
  const id = value.slice(ROKU_ID_PREFIX.length);
  return ROKU_ID_32.test(id) && `${ROKU_ID_PREFIX}${id}` === value;
}

export function isAndroidMacAddress(value: string): boolean {
  return ANDROID_MAC.test(value);
}

/** MAC Android e chave Roku nunca compartilham o mesmo espaço de string. */
export function rokuKeyCollidesWithAndroidMac(key: string): boolean {
  return isAndroidMacAddress(key);
}
