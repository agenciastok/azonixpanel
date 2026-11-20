import assert from "node:assert/strict";
import test from "node:test";

import { deriveDeviceKey, deriveDisplayMac, deriveRokuPublicCodes } from "@/lib/roku-codes";
import { isLocalUnicastMac, sixDigitKeyFromInt } from "@/lib/virtual-mac";

const ID = "abcdefghijklmnopqrstuvwxyz123456";
const HYPHENS = "abcdabcd-abcd-abcd-abcd-abcdabcdabcd";
const OTHER = "803994f959c0587483f4481c8b0d220c";

test("mesmo ID gera sempre os mesmos códigos", () => {
  const a = deriveRokuPublicCodes(ID);
  const b = deriveRokuPublicCodes(ID);
  const c = deriveRokuPublicCodes(`roku:${ID}`);
  assert.ok(a);
  assert.deepEqual(a, b);
  assert.deepEqual(a, c);
  assert.equal(deriveDisplayMac("roku", ID), a!.displayMac);
  assert.equal(deriveDeviceKey("roku", ID), a!.deviceKey);
});

test("reinstalação simulada: hífens e maiúsculas não mudam os códigos", () => {
  const compact = deriveRokuPublicCodes(OTHER);
  const hyphens = deriveRokuPublicCodes("803994f9-59c0-5874-83f4-481c8b0d220c");
  const upper = deriveRokuPublicCodes(OTHER.toUpperCase());
  assert.deepEqual(compact, hyphens);
  assert.deepEqual(compact, upper);
});

test("identificadores diferentes produzem códigos diferentes", () => {
  const left = deriveRokuPublicCodes(ID);
  const right = deriveRokuPublicCodes(OTHER);
  assert.ok(left && right);
  assert.notEqual(left.displayMac, right.displayMac);
  assert.notEqual(left.storageKey, right.storageKey);
});

test("MAC virtual tem formato localmente administrado e unicast", () => {
  const mac = deriveDisplayMac("roku", ID);
  assert.ok(mac);
  assert.match(mac, /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/);
  assert.equal(isLocalUnicastMac(mac), true);
  assert.equal(deriveDisplayMac("android", ID), null);
  assert.equal(deriveDisplayMac("roku", "AA:BB:CC:DD:EE:FF"), null);
});

test("device key tem seis dígitos e preserva zeros à esquerda", () => {
  assert.equal(sixDigitKeyFromInt(42), "000042");
  assert.equal(sixDigitKeyFromInt(0), "000000");
  assert.equal(sixDigitKeyFromInt(1000000), "000000");
  const key = deriveDeviceKey("roku", ID);
  assert.ok(key);
  assert.match(key, /^[0-9]{6}$/);
  assert.equal(key.length, 6);
  assert.equal(deriveDeviceKey("roku", "a".repeat(31) + "7"), "028482");
  assert.equal(deriveDeviceKey("android", ID), null);
});

test("separação criptográfica: MAC e device key não compartilham o mesmo digest", () => {
  const mac = deriveDisplayMac("roku", ID)!;
  const key = deriveDeviceKey("roku", ID)!;
  const hex = mac.replace(/:/g, "");
  assert.equal(key === hex.slice(0, 6), false);
});

test("códigos v1 congelados para o ID de homologação", () => {
  assert.deepEqual(deriveRokuPublicCodes(ID), {
    storageKey: "roku:abcdefghijklmnopqrstuvwxyz123456",
    displayMac: "46:99:AF:03:2D:61",
    deviceKey: "826310",
  });
  assert.deepEqual(deriveRokuPublicCodes(OTHER), {
    storageKey: "roku:803994f959c0587483f4481c8b0d220c",
    displayMac: "3A:3A:4F:DA:78:82",
    deviceKey: "585586",
  });
});

test("UUID com hífens só é aceito quando reduz a 32 hex", () => {
  assert.ok(deriveRokuPublicCodes(HYPHENS));
  assert.equal(deriveDisplayMac("roku", "not-a-uuid"), null);
  assert.equal(deriveDeviceKey("roku", "0".repeat(32)), null);
});
