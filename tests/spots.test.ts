import { test } from "node:test";
import assert from "node:assert/strict";
import { driveMinutes } from "../src/lib/drive";
import { DEFAULT_SPOT, SPOTS, driveText, isSpot, spotOf } from "../src/lib/spots";

const at = (lat: number, lon: number, id: string) => driveMinutes(lat, lon)[SPOTS.findIndex((s) => s.id === id)]!;

test("drive times agree with Google Maps (read 24 Dec 2026) to within 20 minutes or 15%", () => {
  const google: [string, number, number, string, number][] = [
    ["Abu Dhabi", 24.4539, 54.3773, "museum", 46],
    ["Abu Dhabi", 24.4539, 54.3773, "moreeb", 164],
    ["Dubai", 25.2048, 55.2708, "tropic", 153],
    ["Al Ruwais", 24.0858, 52.7208, "fort", 127],
    ["Zayed City", 23.6515, 53.702, "dune-road", 57],
    ["Hameem", 22.9685, 54.2464, "tropic", 53],
  ];
  for (const [n, a, o, id, want] of google) {
    const got = at(a, o, id);
    console.log(n, id, Math.round(got), "Google", want);
    assert.ok(Math.abs(got - want) <= Math.max(20, want * 0.15), `${n} to ${id}: ${got}, Google ${want}`);
  }
});

test("near a spot the time is short, and far outside the UAE there is none", () => {
  assert.ok(at(22.978, 53.787, "moreeb") <= 5);
  assert.deepEqual(driveMinutes(41, 29), SPOTS.map(() => null));
});

test("anything without a spot counts as Tal Moreeb", () => {
  assert.equal(DEFAULT_SPOT, "moreeb");
  assert.equal(spotOf(undefined).id, "moreeb");
  assert.equal(spotOf("somewhere").id, "moreeb");
  assert.equal(isSpot("fort"), true);
  assert.equal(driveText(163), "About 2 h 45 min");
  assert.equal(driveText(7), "About 5 min");
});
