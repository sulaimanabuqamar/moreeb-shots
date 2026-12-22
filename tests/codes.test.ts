// Claim codes, prices and the photographer's share.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CODE_RE, PHOTOGRAPHER_SHARE, PRICE_AED, normalizeCode } from "../src/lib/codes";

test("a code is MS- and 4 characters with no look-alikes", () => {
  assert.ok(CODE_RE.test("MS-7KQ2"));
  for (const bad of ["MS-0KQ2", "MS-OKQ2", "MS-1KQ2", "MS-IKQ2", "MS-LKQ2", "MS-7KQ", "MS-7KQ22", "MX-7KQ2"]) assert.ok(!CODE_RE.test(bad), bad);
});

test("codes typed any way are read the same", () => {
  for (const typed of ["MS-7KQ2", "ms-7kq2", "ms 7kq2", "MS7KQ2", "7kq2", " 7KQ2 "]) assert.equal(normalizeCode(typed), "MS-7KQ2", typed);
  for (const typed of ["", "MS-0000", "hello", "MS-7KQ"]) assert.equal(normalizeCode(typed), "", typed);
});

test("price AED 25, photographer keeps AED 20", () => {
  assert.equal(PRICE_AED, 25);
  assert.equal(PRICE_AED * PHOTOGRAPHER_SHARE, 20);
});
