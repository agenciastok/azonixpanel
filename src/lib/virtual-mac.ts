const MAC_RE = /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/;

/** Unicast + locally administered: bit 0 = 0, bit 1 = 1. */
export function isLocalUnicastMac(mac: string): boolean {
  if (!MAC_RE.test(mac)) return false;
  const first = Number.parseInt(mac.slice(0, 2), 16);
  return (first & 0b11) === 0b10;
}

export function formatMac(bytes: Uint8Array): string {
  if (bytes.length < 6) throw new Error("MAC precisa de 6 bytes");
  return Array.from(bytes.slice(0, 6), (byte) => byte.toString(16).padStart(2, "0").toUpperCase()).join(":");
}

export function toLocalUnicastMac(bytes: Uint8Array): string {
  const next = Uint8Array.from(bytes.slice(0, 6));
  next[0] = (next[0] & 0xfe) | 0x02;
  return formatMac(next);
}

export function sixDigitKeyFromInt(n: number): string {
  return String(Math.abs(n) % 1_000_000).padStart(6, "0");
}
