import { createHmac } from "node:crypto";

import { isRokuStorageKey, normalizeRokuChannelClientId, ROKU_ID_PREFIX } from "@/lib/roku-id";
import { sixDigitKeyFromInt, toLocalUnicastMac } from "@/lib/virtual-mac";

/** Domínios HMAC v1 — não alterar; uma troca mudaria todos os códigos visíveis. */
export const ROKU_CODE_VERSION = "v1";
const DISPLAY_MAC_HMAC_KEY = "slimplay.v1.display-mac";
const DEVICE_KEY_HMAC_KEY = "slimplay.v1.device-key";

export type RokuPublicCodes = {
  storageKey: string;
  displayMac: string;
  deviceKey: string;
};

function canonicalRokuId(platform: string, platformDeviceId: string): string | null {
  if (platform.trim().toLowerCase() !== "roku") return null;
  if (isRokuStorageKey(platformDeviceId)) return platformDeviceId.slice(ROKU_ID_PREFIX.length);
  return normalizeRokuChannelClientId(platformDeviceId);
}

function digest(hmacKey: string, platform: string, canonicalId: string): Buffer {
  return createHmac("sha256", hmacKey).update(`${platform}\0${canonicalId}`, "utf8").digest();
}

export function deriveDisplayMac(platform: string, platformDeviceId: string): string | null {
  const id = canonicalRokuId(platform, platformDeviceId);
  if (!id) return null;
  return toLocalUnicastMac(digest(DISPLAY_MAC_HMAC_KEY, "roku", id));
}

export function deriveDeviceKey(platform: string, platformDeviceId: string): string | null {
  const id = canonicalRokuId(platform, platformDeviceId);
  if (!id) return null;
  return sixDigitKeyFromInt(digest(DEVICE_KEY_HMAC_KEY, "roku", id).readUInt32BE(0));
}

export function deriveRokuPublicCodes(platformDeviceId: string): RokuPublicCodes | null {
  const displayMac = deriveDisplayMac("roku", platformDeviceId);
  const deviceKey = deriveDeviceKey("roku", platformDeviceId);
  const id = canonicalRokuId("roku", platformDeviceId);
  if (!displayMac || !deviceKey || !id) return null;
  return { storageKey: `${ROKU_ID_PREFIX}${id}`, displayMac, deviceKey };
}
