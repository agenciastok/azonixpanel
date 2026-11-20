import assert from "node:assert/strict";
import test from "node:test";

import type { DeviceRecord, LinkedDns } from "@/lib/device-access";
import { handleDevicePing, rokuPingHasSecrets, type PingLookup } from "@/lib/device-ping";
import { deriveRokuPublicCodes } from "@/lib/roku-codes";
import { parseDevicePing } from "@/lib/validation";
import { rokuStorageKey } from "@/lib/roku-id";

const ANDROID_MAC = "EE:9E:C1:11:E0:BE";
const ROKU_ID = "803994f959c0587483f4481c8b0d220c";
const ROKU_HYPHENS = "803994f9-59c0-5874-83f4-481c8b0d220c";
const ROKU_ALPHA = "abcdefghijklmnopqrstuvwxyz123456";
const ROKU_KEY = rokuStorageKey(ROKU_ID)!;

function device(overrides: Partial<DeviceRecord> = {}): DeviceRecord {
  return {
    listId: null,
    dns_id: null,
    mac_address: ANDROID_MAC,
    username: "",
    password: "",
    parental_pin: "0000",
    deviceKey: "123456",
    is_activated: false,
    expires_at: null,
    created_at: new Date().toISOString(),
    dns_servers: null,
    ...overrides,
  };
}

function memoryLookup(seed: DeviceRecord[] = []): PingLookup & { inserts: string[]; updates: string[] } {
  const rows = new Map(seed.map((row) => [row.mac_address, row]));
  const inserts: string[] = [];
  const updates: string[] = [];
  return {
    inserts,
    updates,
    async findDevice(id) {
      return rows.get(id) ?? null;
    },
    async findDevices(id) {
      const row = rows.get(id);
      return row ? [row] : [];
    },
    async registerPending(mac, deviceKey) {
      inserts.push(mac);
      if (!rows.has(mac)) {
        rows.set(mac, device({ mac_address: mac, deviceKey: deviceKey ?? null }));
      }
    },
    async updateDeviceKey(mac, deviceKey) {
      updates.push(mac);
      const current = rows.get(mac);
      if (current) rows.set(mac, { ...current, deviceKey });
    },
    async dnsServersByHost() {
      return new Map<string, LinkedDns>();
    },
  };
}

test("Android com MAC existente não insere de novo", async () => {
  const lookup = memoryLookup([device()]);
  const parsed = parseDevicePing({ mac: ANDROID_MAC, device_key: "123456" });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = await handleDevicePing(parsed.value, lookup);
  assert.equal(result.status, 200);
  assert.equal(result.body.registered, true);
  assert.equal(result.writes.inserted, false);
  assert.deepEqual(lookup.inserts, []);
});

test("Android com MAC desconhecido cria cadastro e inicia trial", async () => {
  const lookup = memoryLookup();
  const parsed = parseDevicePing({ mac: "aa:bb:cc:dd:ee:ff", device_key: "654321" });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = await handleDevicePing(parsed.value, lookup);
  assert.equal(result.writes.inserted, true);
  assert.equal(lookup.inserts[0], "AA:BB:CC:DD:EE:FF");
  assert.equal(result.body.registered, true);
  assert.equal(result.body.access, "trial");
  assert.ok("lists" in result.body);
  assert.equal(result.body.display_mac, undefined);
});

test("Android com UUID de fallback continua normalizando para MAC", async () => {
  const lookup = memoryLookup();
  const parsed = parseDevicePing({ mac: "550e8400-e29b-41d4-a716-446655440000", device_key: "123456" });
  assert.equal(parsed.ok, true);
  if (!parsed.ok || parsed.value.kind !== "android") return;
  assert.equal(parsed.value.data.mac, "55:0E:84:00:E2:9B");
  const result = await handleDevicePing(parsed.value, lookup);
  assert.equal(result.writes.inserted, true);
  assert.equal(lookup.inserts[0], "55:0E:84:00:E2:9B");
});

test("Android rejeita identificador arbitrário e chave roku:", () => {
  const junk = parseDevicePing({ mac: "roku-device" });
  assert.equal(junk.ok, false);
  const rokuAsAndroid = parseDevicePing({ mac: ROKU_KEY });
  assert.equal(rokuAsAndroid.ok, false);
  const alpha32 = parseDevicePing({ mac: ROKU_ALPHA });
  assert.equal(alpha32.ok, false);
});

test("Roku válido desconhecido não insere e não devolve segredo", async () => {
  const lookup = memoryLookup();
  const parsed = parseDevicePing({
    platform: "roku",
    platform_device_id: ROKU_ID,
    device_model: "Roku Ultra",
    app_version: "1.0.0",
  });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.value.kind, "roku");
  if (parsed.value.kind !== "roku") return;
  assert.equal(parsed.value.data.platform_device_id, ROKU_KEY);

  const [first, second] = await Promise.all([
    handleDevicePing(parsed.value, lookup),
    handleDevicePing(parsed.value, lookup),
  ]);
  const codes = deriveRokuPublicCodes(ROKU_ID)!;
  assert.equal(first.body.device_status, "unknown");
  assert.equal(second.body.device_status, "unknown");
  assert.equal(first.writes.inserted, false);
  assert.deepEqual(lookup.inserts, []);
  assert.equal(rokuPingHasSecrets(first.body), false);
  assert.equal(first.body.display_mac, codes.displayMac);
  assert.equal(first.body.device_key, codes.deviceKey);
  assert.equal(second.body.display_mac, first.body.display_mac);
  assert.equal(first.body.username, undefined);
});

test("Roku registrado não devolve playlist nem PIN", async () => {
  const dns: LinkedDns = {
    id: 13,
    dns_url: "http://secret.example:8080",
    status: true,
    partner_code: "221078",
  };
  const lookup = memoryLookup([
    device({
      mac_address: ROKU_KEY,
      listId: 9,
      dns_id: 13,
      username: "xtream-user",
      password: "xtream-pass",
      dns_servers: dns,
    }),
  ]);
  const parsed = parseDevicePing({ platform: "roku", platform_device_id: ROKU_ID });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = await handleDevicePing(parsed.value, lookup);
  assert.equal(result.body.device_status, "registered");
  assert.equal(result.body.access, "partner");
  assert.equal(result.body.credentials_available, true);
  assert.equal(result.body.display_mac, deriveRokuPublicCodes(ROKU_ID)!.displayMac);
  assert.equal(result.body.device_key, deriveRokuPublicCodes(ROKU_ID)!.deviceKey);
  assert.equal(rokuPingHasSecrets(result.body), false);
  assert.equal(result.body.username, undefined);
  assert.equal(result.body.password, undefined);
  assert.equal(result.body.dns_url, undefined);
  assert.equal(result.body.lists, undefined);
  assert.equal(lookup.inserts.length, 0);
});

test("Roku bloqueado", async () => {
  const lookup = memoryLookup([
    device({
      mac_address: ROKU_KEY,
      created_at: "2020-01-01T00:00:00.000Z",
      is_activated: false,
    }),
  ]);
  const parsed = parseDevicePing({ platform: "roku", platform_device_id: ROKU_ID });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = await handleDevicePing(parsed.value, lookup);
  assert.equal(result.body.device_status, "blocked");
  assert.equal(result.body.blocked, true);
  assert.equal(result.body.access, "expired");
  assert.equal(result.body.credentials_available, false);
  assert.equal(rokuPingHasSecrets(result.body), false);
});

test("identificador Roku inválido", () => {
  const mac = parseDevicePing({ platform: "roku", platform_device_id: ANDROID_MAC });
  assert.equal(mac.ok, false);
  const zeros = parseDevicePing({ platform: "roku", platform_device_id: "0".repeat(32) });
  assert.equal(zeros.ok, false);
  const zeroUuid = parseDevicePing({
    platform: "roku",
    platform_device_id: "00000000-0000-0000-0000-000000000000",
  });
  assert.equal(zeroUuid.ok, false);
  const prefixed = parseDevicePing({ platform: "roku", platform_device_id: ROKU_KEY });
  assert.equal(prefixed.ok, false);
  const shortId = parseDevicePing({ platform: "roku", platform_device_id: "abc123" });
  assert.equal(shortId.ok, false);
});

test("Roku aceita 32 alfanuméricos e UUID com hífens como o mesmo id", () => {
  const compact = parseDevicePing({ platform: "roku", platform_device_id: ROKU_ID });
  const hyphens = parseDevicePing({ platform: "roku", platform_device_id: ROKU_HYPHENS });
  const alpha = parseDevicePing({ platform: "roku", platform_device_id: ROKU_ALPHA });
  assert.equal(compact.ok, true);
  assert.equal(hyphens.ok, true);
  assert.equal(alpha.ok, true);
  if (!compact.ok || compact.value.kind !== "roku") return;
  if (!hyphens.ok || hyphens.value.kind !== "roku") return;
  if (!alpha.ok || alpha.value.kind !== "roku") return;
  assert.equal(compact.value.data.platform_device_id, ROKU_KEY);
  assert.equal(hyphens.value.data.platform_device_id, ROKU_KEY);
  assert.equal(alpha.value.data.platform_device_id, `roku:${ROKU_ALPHA}`);
});

test("plataforma Roku não cai no fluxo Android mesmo com MAC no body", () => {
  const parsed = parseDevicePing({
    platform: "roku",
    mac: ANDROID_MAC,
    platform_device_id: ROKU_ID,
  });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.value.kind, "roku");
});

test("colisão: Channel Client ID que fabricaria MAC não usa esse MAC", async () => {
  const uuid = "550e8400e29b41d4a716446655440000";
  const fabricated = "55:0E:84:00:E2:9B";
  const lookup = memoryLookup([
    device({
      mac_address: fabricated,
      username: "android-user",
      password: "android-pass",
      dns_id: 1,
      dns_servers: { id: 1, dns_url: "http://android.example", status: true, partner_code: "111111" },
    }),
  ]);
  const parsed = parseDevicePing({ platform: "roku", platform_device_id: uuid });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const result = await handleDevicePing(parsed.value, lookup);
  assert.equal(result.body.device_status, "unknown");
  assert.equal(lookup.inserts.length, 0);
  const android = await lookup.findDevice(fabricated);
  assert.equal(android?.username, "android-user");
});
