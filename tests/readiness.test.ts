// What the driver is told once the erase job has looked at the photos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { heldNote, readyTitle } from "../src/lib/readiness";

test("ready photos are counted", () => {
  assert.equal(readyTitle(1, 0), "1 photo is ready");
  assert.equal(readyTitle(3, 1), "3 photos are ready");
});

test("held photos are never hidden from the driver", () => {
  assert.equal(heldNote(1, 1), "We couldn't find your car in 1 photo, so it isn't shown.");
  assert.equal(heldNote(2, 2), "We couldn't find your car in 2 photos, so they aren't shown.");
  assert.equal(readyTitle(0, 1), "We couldn't find your car");
  assert.match(heldNote(0, 1), /none are shown/);
  assert.equal(heldNote(2, 0), "");
});
