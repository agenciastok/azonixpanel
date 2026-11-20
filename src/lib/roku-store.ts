import "server-only";

import { codeLoginDecision, findDevice, findDnsByCode, linkDevice } from "@/lib/devices";
import { deriveDisplayMac } from "@/lib/roku-codes";
import { RokuMacCollisionError, type RokuPublicCodes, type RokuRegisterStore } from "@/lib/roku-register";
import { supabaseAdmin } from "@/lib/supabase";

export const rokuRegisterStore: RokuRegisterStore = {
  findDevice,
  findDnsByCode,
  codeLoginDecision,
  async findRokuByStorageKey(storageKey) {
    const { data, error } = await supabaseAdmin()
      .from("roku_devices")
      .select("storage_key, display_mac")
      .eq("storage_key", storageKey)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const device = await findDevice(storageKey);
    return {
      storageKey: data.storage_key,
      displayMac: data.display_mac,
      deviceKey: device?.deviceKey ?? "",
    };
  },
  async findRokuByDisplayMac(mac) {
    const { data, error } = await supabaseAdmin()
      .from("roku_devices")
      .select("storage_key, display_mac")
      .eq("display_mac", mac)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const device = await findDevice(data.storage_key);
    return {
      storageKey: data.storage_key,
      displayMac: data.display_mac,
      deviceKey: device?.deviceKey ?? "",
    };
  },
  async insertDeviceMac(row) {
    const { error } = await supabaseAdmin().from("device_macs").insert({
      mac_address: row.storageKey,
      device_key: row.deviceKey,
      is_activated: false,
    });
    if (error && error.code !== "23505") throw error;
  },
  async insertRokuMap(row) {
    const { error } = await supabaseAdmin().from("roku_devices").insert({
      storage_key: row.storageKey,
      display_mac: row.displayMac,
      device_model: row.deviceModel ?? null,
      app_version: row.appVersion ?? null,
    });
    if (error?.code === "23505") {
      const existing = await rokuRegisterStore.findRokuByStorageKey(row.storageKey);
      if (existing) return;
      throw new RokuMacCollisionError(row.displayMac);
    }
    if (error) throw error;
  },
  linkDevice,
};

export async function resolvePanelMac(mac: string): Promise<string> {
  const normalized = mac.trim().toUpperCase();
  const mapped = await rokuRegisterStore.findRokuByDisplayMac(normalized);
  if (mapped) return mapped.storageKey;

  const { data, error } = await supabaseAdmin()
    .from("device_macs")
    .select("mac_address")
    .like("mac_address", "roku:%");
  if (error) throw error;
  for (const row of data ?? []) {
    if (deriveDisplayMac("roku", row.mac_address) === normalized) return row.mac_address;
  }
  return mac;
}

export function toPublicCodes(
  row: { storage_key: string; display_mac: string },
  deviceKey: string,
): RokuPublicCodes {
  return { storageKey: row.storage_key, displayMac: row.display_mac, deviceKey };
}
