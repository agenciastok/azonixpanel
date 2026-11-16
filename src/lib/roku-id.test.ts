import assert from "node:assert/strict";
import test from "node:test";

import { normalizeMac } from "@/lib/validation";
import {
  isAndroidMacAddress,
  isRokuStorageKey,
  rokuKeyCollidesWithAndroidMac,
  rokuStorageKey,
} from "@/lib/roku-id";

const ID_32 = "803994f959c0587483f4481c8b0d220c";
const ID_HYPHENS = "803994f9-59c0-5874-83f4-481c8b0d220c";
const ID_ALPHA = "abcdefghijklmnopqrstuvwxyz123456";
const KEY = `roku:${ID_32}`;

test("GetChannelClientId de 32 alfanuméricos cabe em varchar(64)", () => {
  const key = rokuStorageKey(ID_32);
  assert.equal(key, KEY);
  assert.equal(key!.length, 37);
  assert.ok(key!.length <= 64);
  assert.equal(isRokuStorageKey(key!), true);
});

test("32 caracteres com letras além de a-f são válidos", () => {
  const key = rokuStorageKey(ID_ALPHA);
  assert.equal(key, `roku:${ID_ALPHA}`);
  assert.equal(key!.length, 37);
});

test("UUID com hífens é normalizado para os 32 caracteres, não armazenado com hífen", () => {
  assert.equal(rokuStorageKey(ID_HYPHENS), KEY);
  assert.equal(rokuStorageKey(ID_HYPHENS.toUpperCase()), KEY);
  assert.equal(rokuStorageKey(ID_32.toUpperCase()), KEY);
});

test("rejeita identificadores Roku inválidos", () => {
  assert.equal(rokuStorageKey("0".repeat(32)), null);
  assert.equal(rokuStorageKey("00000000-0000-0000-0000-000000000000"), null);
  assert.equal(rokuStorageKey(KEY), null);
  assert.equal(rokuStorageKey("AA:BB:CC:DD:EE:FF"), null);
  assert.equal(rokuStorageKey("not-a-uuid"), null);
  assert.equal(rokuStorageKey(""), null);
  assert.equal(rokuStorageKey("abc"), null);
  assert.equal(rokuStorageKey(`${ID_32}extra`), null);
  assert.equal(rokuStorageKey("803994f959c0587483f4481c8b0d220c!"), null);
  assert.equal(rokuStorageKey("803994f9 59c0587483f4481c8b0d220c"), null);
});

test("chave Roku não colide com MAC Android", () => {
  assert.equal(isAndroidMacAddress(KEY), false);
  assert.equal(rokuKeyCollidesWithAndroidMac(KEY), false);
  assert.equal(isAndroidMacAddress("EE:9E:C1:11:E0:BE"), true);
});

test("32 caracteres Roku não são gravados como MAC fabricado", () => {
  const fabricated = normalizeMac(ID_HYPHENS);
  const key = rokuStorageKey(ID_32)!;
  assert.equal(fabricated, "80:39:94:F9:59:C0");
  assert.notEqual(key, fabricated);
  assert.notEqual(key, ID_HYPHENS);
});
