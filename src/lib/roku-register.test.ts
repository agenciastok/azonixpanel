import assert from "node:assert/strict";
import test from "node:test";

import type { DeviceRecord, LinkedDns } from "@/lib/device-access";
import { handleDevicePing } from "@/lib/device-ping";
import { deriveRokuPublicCodes } from "@/lib/roku-codes";
import {
  identityDoesNotIssueSession,
  registerRokuDevice,
  RokuMacCollisionError,
  rokuIdentity,
  rokuPublicBodyHasSecrets,
  type RokuPublicCodes,
  type RokuRegisterStore,
} from "@/lib/roku-register";
import { issueRokuSession, readRokuSession } from "@/lib/roku-session";
import { parseDevicePing } from "@/lib/validation";
import { rokuStorageKey } from "@/lib/roku-id";

const SECRET = "test-auth-secret-for-roku-session";
const ROKU_ID = "abcdefghijklmnopqrstuvwxyz123456";
const STORAGE = rokuStorageKey(ROKU_ID)!;
const DERIVED = deriveRokuPublicCodes(ROKU_ID)!;
const DNS: LinkedDns = {
  id: 13,
  dns_url: "http://secret.example:8080",
  status: true,
  partner_code: "221078",
  limit_reached: false,
};

function memory(): RokuRegisterStore & {
  devices: Map<string, DeviceRecord>;
  maps: Map<string, RokuPublicCodes>;
  inserts: string[];
} {
  const devices = new Map<string, DeviceRecord>();
  const maps = new Map<string, RokuPublicCodes>();
  const inserts: string[] = [];
  return {
    devices,
    maps,
    inserts,
    async findDevice(id) {
      return devices.get(id) ?? null;
    },
    async findDnsByCode(code) {
      return code === "221078" ? DNS : null;
    },
    async codeLoginDecision(dns) {
      if (!dns.status) return "inactive";
      if (dns.limit_reached) return "limit";
      return "ok";
    },
    async findRokuByStorageKey(storageKey) {
      return maps.get(storageKey) ?? null;
    },
    async findRokuByDisplayMac(mac) {
      return [...maps.values()].find((row) => row.displayMac === mac) ?? null;
    },
    async insertDeviceMac(row) {
      inserts.push(row.storageKey);
      if (devices.has(row.storageKey)) return;
      devices.set(row.storageKey, {
        listId: null,
        dns_id: null,
        mac_address: row.storageKey,
        username: "",
        password: "",
        deviceKey: row.deviceKey,
        is_activated: false,
        expires_at: null,
        created_at: "2026-01-15T12:00:00.000Z",
        dns_servers: null,
      });
    },
    async insertRokuMap(row) {
      const taken = [...maps.values()].find((item) => item.displayMac === row.displayMac);
      if (taken && taken.storageKey !== row.storageKey) throw new RokuMacCollisionError(row.displayMac);
      if (devices.has(row.displayMac)) throw new RokuMacCollisionError(row.displayMac);
      if (maps.has(row.storageKey)) return;
      maps.set(row.storageKey, row);
    },
    async linkDevice(storageKey, dnsId, _existing, provided) {
      const current = devices.get(storageKey);
      if (!current || !provided.username || !provided.password) return null;
      devices.set(storageKey, {
        ...current,
        listId: 9,
        dns_id: dnsId,
        username: provided.username,
        password: provided.password,
        dns_servers: DNS,
      });
      return { username: provided.username, password: provided.password };
    },
  };
}

async function pingOnly(store: ReturnType<typeof memory>) {
  const parsed = parseDevicePing({ platform: "roku", platform_device_id: ROKU_ID });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return null;
  return handleDevicePing(parsed.value, {
    findDevice: (id) => store.findDevice(id),
    findDevices: async () => [],
    registerPending: async () => {
      throw new Error("ping não pode gravar");
    },
    updateDeviceKey: async () => {
      throw new Error("ping não pode gravar");
    },
    dnsServersByHost: async () => new Map(),
  });
}

test("cadastro autorizado persiste os códigos derivados e não reinicia trial", async () => {
  const store = memory();
  const first = await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  assert.equal(first.status, 200);
  assert.equal(first.wrote, true);
  assert.equal(first.body.display_mac, DERIVED.displayMac);
  assert.equal(first.body.device_key, DERIVED.deviceKey);
  assert.equal(rokuPublicBodyHasSecrets(first.body), false);
  const createdAt = store.devices.get(STORAGE)?.created_at;
  const expiresAt = store.devices.get(STORAGE)?.expires_at;
  store.devices.set(STORAGE, {
    ...store.devices.get(STORAGE)!,
    is_activated: true,
    expires_at: "2026-06-01T00:00:00.000Z",
  });

  const again = await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  assert.equal(again.body.display_mac, first.body.display_mac);
  assert.equal(again.body.device_key, first.body.device_key);
  assert.equal(store.inserts.filter((id) => id === STORAGE).length, 1);
  assert.equal(store.devices.get(STORAGE)?.created_at, createdAt);
  assert.equal(store.devices.get(STORAGE)?.expires_at, "2026-06-01T00:00:00.000Z");
  assert.equal(store.devices.get(STORAGE)?.is_activated, true);
  void expiresAt;
});

test("concorrência no mesmo Channel Client ID não duplica", async () => {
  const store = memory();
  const input = { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" };
  const opts = { writesEnabled: true, authSecret: SECRET };
  const [a, b] = await Promise.all([registerRokuDevice(input, store, opts), registerRokuDevice(input, store, opts)]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(store.maps.size, 1);
  assert.equal(store.devices.size, 1);
  assert.equal(a.body.display_mac, DERIVED.displayMac);
  assert.equal(b.body.display_mac, DERIVED.displayMac);
});

test("colisão de MAC virtual com outro cadastro é recusada", async () => {
  const store = memory();
  store.maps.set("roku:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", {
    storageKey: "roku:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    displayMac: DERIVED.displayMac,
    deviceKey: "000001",
  });
  const result = await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  assert.equal(result.status, 409);
  assert.equal(store.inserts.length, 0);
});

test("cadastro recusa ambiente sem escrita e credencial inválida", async () => {
  const store = memory();
  const disabled = await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: false, authSecret: SECRET },
  );
  assert.equal(disabled.status, 503);
  assert.equal(store.inserts.length, 0);

  const bad = await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "000000", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  assert.equal(bad.status, 401);
});

test("identidade autenticada devolve códigos derivados e nunca playlists", async () => {
  const store = memory();
  const created = await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  const token = String(created.body.session_token);
  const session = readRokuSession(token, SECRET);
  assert.ok(session);
  const identity = await rokuIdentity(session!.storageKey, store);
  assert.equal(identity.status, 200);
  assert.equal(identity.body.display_mac, DERIVED.displayMac);
  assert.equal(identityDoesNotIssueSession(identity.body), true);
  assert.equal(rokuPublicBodyHasSecrets(identity.body), false);
});

test("token de outro aparelho não lê o primeiro", async () => {
  const store = memory();
  await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  const foreign = issueRokuSession("roku:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", SECRET);
  const session = readRokuSession(foreign.token, SECRET);
  assert.ok(session);
  const identity = await rokuIdentity(session.storageKey, store);
  assert.equal(identity.status, 404);
  assert.equal(identity.body.device_status, "unknown");
  assert.equal(rokuPublicBodyHasSecrets(identity.body), false);
});

test("dispositivo bloqueado continua sem credenciais", async () => {
  const store = memory();
  await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  const row = store.devices.get(STORAGE)!;
  store.devices.set(STORAGE, {
    ...row,
    dns_servers: { ...DNS, status: false },
  });
  const identity = await rokuIdentity(STORAGE, store);
  assert.equal(identity.body.device_status, "blocked");
  assert.equal(identity.body.display_mac, DERIVED.displayMac);
  assert.equal(rokuPublicBodyHasSecrets(identity.body), false);
});

test("ping Roku desconhecido devolve códigos públicos sem INSERT", async () => {
  const store = memory();
  const first = await pingOnly(store);
  const second = await pingOnly(store);
  assert.ok(first && second);
  assert.equal(first.body.device_status, "unknown");
  assert.equal(first.writes.inserted, false);
  assert.equal(store.inserts.length, 0);
  assert.equal(first.body.display_mac, DERIVED.displayMac);
  assert.equal(first.body.device_key, DERIVED.deviceKey);
  assert.equal(second.body.display_mac, first.body.display_mac);
  assert.equal(rokuPublicBodyHasSecrets(first.body), false);
});

test("trial vencido no ping não grava e não troca códigos", async () => {
  const store = memory();
  store.devices.set(STORAGE, {
    listId: null,
    dns_id: null,
    mac_address: STORAGE,
    username: "",
    password: "",
    deviceKey: DERIVED.deviceKey,
    is_activated: false,
    expires_at: "2020-01-01T00:00:00.000Z",
    created_at: "2020-01-01T00:00:00.000Z",
    dns_servers: null,
  });
  const result = await pingOnly(store);
  assert.ok(result);
  assert.equal(result.body.device_status, "blocked");
  assert.equal(result.body.access, "expired");
  assert.equal(result.body.display_mac, DERIVED.displayMac);
  assert.equal(result.body.device_key, DERIVED.deviceKey);
  assert.equal(result.writes.inserted, false);
  assert.equal(store.devices.get(STORAGE)?.created_at, "2020-01-01T00:00:00.000Z");
});

test("limite de parceiro e credencial vazia não gravam", async () => {
  const store = memory();
  const limitedDns: LinkedDns = { ...DNS, limit_reached: true };
  store.findDnsByCode = async (code) => (code === "221078" ? limitedDns : null);
  store.codeLoginDecision = async (dns) => (dns.limit_reached ? "limit" : "ok");
  const limited = await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  assert.equal(limited.status, 403);
  assert.equal(store.inserts.length, 0);

  store.findDnsByCode = async (code) => (code === "221078" ? DNS : null);
  store.codeLoginDecision = async () => "ok";
  const missing = await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  assert.equal(missing.status, 401);
  assert.equal(store.inserts.length, 0);
});

test("MAC virtual e device key não autenticam identidade", async () => {
  const store = memory();
  const created = await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  assert.equal(await rokuIdentity(String(created.body.display_mac), store).then((row) => row.status), 401);
  assert.equal(readRokuSession(String(created.body.device_key), SECRET), null);
  const expired = issueRokuSession(STORAGE, SECRET, Date.now() - 13 * 60 * 60 * 1000);
  assert.equal(readRokuSession(expired.token, SECRET), null);
});

test("Android continua independente do cadastro Roku", async () => {
  const store = memory();
  await registerRokuDevice(
    { platformDeviceId: ROKU_ID, code: "221078", username: "user", password: "pass" },
    store,
    { writesEnabled: true, authSecret: SECRET },
  );
  const parsed = parseDevicePing({ mac: "EE:9E:C1:11:E0:BE", device_key: "123456" });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const android = await handleDevicePing(parsed.value, {
    findDevice: async (id) => (id === "EE:9E:C1:11:E0:BE" ? {
      listId: null,
      dns_id: null,
      mac_address: id,
      username: "",
      password: "",
      deviceKey: "123456",
      is_activated: false,
      expires_at: null,
      created_at: new Date().toISOString(),
      dns_servers: null,
    } : store.devices.get(id) ?? null),
    findDevices: async (id) => {
      const row = id === "EE:9E:C1:11:E0:BE" ? null : store.devices.get(id);
      return row ? [row] : [];
    },
    registerPending: async () => undefined,
    updateDeviceKey: async () => undefined,
    dnsServersByHost: async () => new Map(),
  });
  assert.equal(android.body.registered, true);
  assert.ok("lists" in android.body);
  assert.equal(android.body.display_mac, undefined);
});
