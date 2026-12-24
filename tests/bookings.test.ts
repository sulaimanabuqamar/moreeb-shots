// A booking from the day it is made to its photos: the days and times on offer, what the driver is told, and the names on the map.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { canCancel, isOpen, stateOf, type Facts } from "../src/lib/bookingState";
import { carName } from "../src/lib/car";
import { PARTS, dubaiToday, hoursOf, nextWeekendDay, partsLeft, timeHasCome } from "../src/lib/days";
import { tr } from "../src/lib/i18n";
import { firstName } from "../src/lib/names";
import { joinPlate, startsWithNumber } from "../src/lib/plate";
import { spread } from "../src/lib/spread";

const at = (t: string) => Date.parse(`2026-12-26T${t}:00+04:00`), SAT = "2026-12-26";

test("the day is the day in Dubai", () => {
  assert.equal(dubaiToday(Date.parse("2026-12-25T20:30:00Z")), SAT);
  assert.equal(dubaiToday(Date.parse("2026-12-25T19:30:00Z")), "2026-12-25");
});

test("the next weekend day is never today or tomorrow", () => {
  assert.equal(nextWeekendDay("2026-12-24"), SAT); // Thursday
  assert.equal(nextWeekendDay("2026-12-25"), "2026-12-27"); // Friday: Saturday is "Tomorrow"
  assert.equal(nextWeekendDay(SAT), "2027-01-02");
});

test("times that have passed today are not offered", () => {
  assert.deepEqual(partsLeft(SAT, at("09:00")), ["Morning", "Afternoon", "Sunset"]);
  assert.deepEqual(partsLeft(SAT, at("13:00")), ["Afternoon", "Sunset"]);
  assert.deepEqual(partsLeft(SAT, at("16:45")), ["Sunset"]);
  assert.deepEqual(partsLeft(SAT, at("18:30")), []);
  assert.deepEqual(partsLeft("2026-12-27", at("23:00")), [...PARTS]);
  assert.deepEqual(partsLeft("2026-12-25", at("09:00")), []);
});

test("sunset follows the season", () => {
  const [, dec] = hoursOf("2026-12-26", "Sunset"), [, jun] = hoursOf("2026-06-21", "Sunset");
  assert.ok(Math.abs(dec - 30 - (17 * 60 + 40)) < 6 && Math.abs(jun - 30 - (19 * 60 + 16)) < 6);
});

test("a booking's moment comes on its day, at its time", () => {
  assert.equal(timeHasCome(SAT, "Now", at("09:00")), true);
  assert.equal(timeHasCome(SAT, "Sunset", at("09:00")), false);
  assert.equal(timeHasCome(SAT, "Sunset", at("16:30")), true);
  assert.equal(timeHasCome("2026-12-27", "Morning", at("23:00")), false);
});

const F: Facts = {
  status: "live", job: "waiting", day: SAT, part: "Now", accepted: false, hasCode: true, bookedAt: at("10:00"), photos: 0, ready: 0, held: 0, waiting: 0,
  wasReady: false, lastUploadAt: null, processedUpTo: null,
};
const says = (f: Partial<Facts>, t = "11:00") => stateOf({ ...F, ...f }, at(t));

test("a booking for now goes from finding to ready", () => {
  assert.equal(says({}), "finding");
  assert.equal(says({ job: "accepted", accepted: true }), "coming");
  assert.equal(says({ job: "shooting", accepted: true }), "taking");
  const sent = { job: "done", accepted: true, photos: 2, lastUploadAt: at("10:50") };
  assert.equal(says(sent), "preparing");
  assert.equal(says({ ...sent, processedUpTo: at("10:51"), ready: 2 }), "ready");
  assert.equal(says({ ...sent, processedUpTo: at("10:51"), held: 2 }), "not-found");
  assert.equal(says({ ...sent, processedUpTo: at("10:51"), wasReady: true }), "gone"); // nobody bought them
});

test("a booking for another day waits, and moves by itself", () => {
  const later = { status: "waiting", job: null, day: "2026-12-27", part: "Sunset" };
  assert.equal(says(later), "finding");
  assert.equal(says({ ...later, status: "accepted", accepted: true }), "booked");
  assert.equal(says({ ...later, status: "accepted", accepted: true, day: SAT }), "coming"); // the day has come
  assert.equal(says({ ...later, hasCode: false }), "needs-car"); // booked in the old app, which asked for the plate on the day
});

test("a time that went by without photos is over", () => {
  assert.equal(says({ bookedAt: at("10:00") - 864e5 - 1 }, "10:00"), "passed");
  assert.equal(says({ day: "2026-12-25", part: "Sunset" }), "passed");
  assert.equal(says({ job: null }), "passed"); // a code from the old app that nobody was asked about
});

test("cancelling is offered until the first photo, and only open bookings come first", () => {
  assert.deepEqual((["finding", "booked", "coming", "taking", "preparing", "ready"] as const).map(canCancel), [true, true, true, true, false, false]);
  assert.deepEqual((["taking", "preparing", "ready", "not-found", "gone", "passed", "cancelled"] as const).map(isOpen), [true, true, false, false, false, false, false]);
});

test("drivers see a first name only", () => {
  assert.equal(firstName("hamdan al mansoori"), "Hamdan");
  assert.equal(firstName("Abdul Rahman Ali"), "Abdul Rahman");
  assert.equal(firstName("أبو خالد"), "أبو خالد");
  assert.equal(firstName("  "), "Your photographer");
});

test("Abu Dhabi, Sharjah and Kuwait plates start with a number", () => {
  assert.deepEqual(["ABU DHABI", "SHARJAH", "KUWAIT", "DUBAI"].map(startsWithNumber), [true, true, true, false]);
  assert.equal(joinPlate("ABU DHABI", "16", "47213"), "ABU DHABI 16 47213");
});

test("a car typed in Arabic reads model first", () => {
  assert.equal(carName({ colour: "White", model: "Patrol" }), "White Patrol");
  assert.equal(carName({ colour: "أبيض", model: "باترول" }), "باترول أبيض");
});

test("names on the map never overlap and keep their order", () => {
  for (const want of [[300, 305, 280, 100, 40], [10, 10, 10, 10, 10], [500, 20, 510, 505, 30]]) {
    const y = spread(want, 26, 520), o = y.map((_, i) => i).sort((a, b) => y[a] - y[b]);
    for (let k = 1; k < o.length; k++) assert.ok(y[o[k]] - y[o[k - 1]] >= 26 - 1e-6);
    assert.ok(Math.max(...y) <= 520 + 1e-6);
  }
  assert.deepEqual(spread([10, 100], 26), [10, 100]); // far apart: beside their own pins
});

test("every line written on a driver's or photographer's screen has Arabic", () => {
  const files = ["src/app", "src/components"].flatMap((d) => readdirSync(d, { recursive: true, encoding: "utf8" }).map((f) => `${d}/${f}`)).filter((f) => f.endsWith(".tsx") && !f.includes("/admin/"));
  const missing = files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]) as string).filter((s) => /[A-Za-z]{2}/.test(s) && s !== "English" && tr("ar", s) === s).map((s) => `${f}: ${s}`));
  assert.deepEqual(missing, []);
});
