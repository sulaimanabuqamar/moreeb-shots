// Payments stay in Stripe test mode: live keys switch the checkout off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isTestKeys } from "../src/lib/pay";

test("test keys turn the test checkout on", () => {
  assert.equal(isTestKeys("rk_test_x", "pk_test_x"), true);
  assert.equal(isTestKeys("sk_test_x", "pk_test_x"), true);
});

test("live or missing keys are refused", () => {
  for (const [sk, pk] of [["sk_live_x", "pk_live_x"], ["rk_live_x", "pk_test_x"], ["sk_test_x", "pk_live_x"], ["", ""], ["sk_test_x", ""]])
    assert.equal(isTestKeys(sk, pk), false, `${sk} ${pk}`);
});
