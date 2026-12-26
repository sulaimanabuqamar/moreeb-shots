// What the driver is told once the erase job has looked at the photos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { heldNote, readyTitle } from "../src/lib/readiness";

test("ready photos are counted", () => {
  assert.equal(readyTitle(1, 0), "1 photo is ready");
  assert.equal(readyTitle(3, 1), "3 photos are ready");
});

test("held photos are never hidden from the driver", () => {
  assert.equal(heldNote(1, 1), "We couldn't tell which car is yours in 1 photo, so you get it as taken, with every car still there.");
  assert.equal(heldNote(2, 2), "We couldn't tell which car is yours in 2 photos, so you get them as taken, with every car still there.");
  assert.equal(readyTitle(0, 1), "We couldn't find your car");
  assert.equal(heldNote(2, 0), "");
});
