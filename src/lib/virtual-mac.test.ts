import assert from "node:assert/strict";
import test from "node:test";

import { isLocalUnicastMac, sixDigitKeyFromInt, toLocalUnicastMac } from "@/lib/virtual-mac";

test("MAC virtual é unicast e localmente administrado", () => {
  const mac = toLocalUnicastMac(Uint8Array.from([0x00, 0x11, 0x22, 0x33, 0x44, 0x55]));
  assert.equal(mac, "02:11:22:33:44:55");
  assert.equal(isLocalUnicastMac(mac), true);
  assert.equal(isLocalUnicastMac("D8:9E:C1:11:E0:BE"), false);
});

test("device key formata seis dígitos com zeros à esquerda", () => {
  assert.equal(sixDigitKeyFromInt(7), "000007");
  assert.equal(sixDigitKeyFromInt(123456), "123456");
});
