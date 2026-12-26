// Unbought photos disappear 24 hours after upload; bought ones stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { expiredUnsold, shownNow } from "../src/lib/expiry";

const H = 3600e3;
const now = Date.parse("2026-12-26T12:00:00Z");
const at = (hoursAgo: number) => new Date(now - hoursAgo * H);

test("a ready photo shows for 24 hours, then hides", () => {
  assert.equal(shownNow({ ready: true, uploadedAt: at(1) }, false, now), true);
  assert.equal(shownNow({ ready: true, uploadedAt: at(23.9) }, false, now), true);
  assert.equal(shownNow({ ready: true, uploadedAt: at(24.1) }, false, now), false);
});

test("a photo where the driver's car couldn't be picked is shown as taken, for 24 hours", () => {
  assert.equal(shownNow({ held: true, uploadedAt: at(1) }, false, now), true);
  assert.equal(shownNow({ held: true, uploadedAt: at(24.1) }, false, now), false);
});

test("a photo the job hasn't looked at yet is never shown unless bought", () => {
  assert.equal(shownNow({ ready: false, uploadedAt: at(1) }, false, now), false);
  assert.equal(shownNow({ uploadedAt: at(1) }, false, now), false);
});

test("a bought photo stays", () => {
  assert.equal(shownNow({ ready: true, uploadedAt: at(48) }, true, now), true);
  assert.equal(expiredUnsold(at(48), true, now), false);
});

test("an unbought photo older than 24 hours is never served", () => {
  assert.equal(expiredUnsold(at(24.1), false, now), true);
  assert.equal(expiredUnsold(at(23), false, now), false);
});
