// A booking from the day it is made to its photos: the days and times on offer, what the driver is told, and the names on the map.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { canCancel, isOpen, stateOf, type Facts } from "../src/lib/bookingState";
import { carName } from "../src/lib/car";
import { SLOTS, bestSlots, bySoonest, dubaiToday, minutesUntil, nextWeekendDay, partOfDay, slotOver, slotsLeft, sunset, timeHasCome } from "../src/lib/days";
import { tr } from "../src/lib/i18n";
import { firstName } from "../src/lib/names";
import { joinPlate, startsWithNumber } from "../src/lib/plate";
import { SPOTS } from "../src/lib/spots";
import { spread } from "../src/lib/spread";
import { people, timeText } from "../src/lib/when";
import { fromYou } from "../src/lib/where";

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

test("half-hour slots from 5 AM to midnight; today only the ones that haven't started", () => {
  assert.equal(SLOTS.length, 38);
  assert.deepEqual([SLOTS[0], SLOTS.at(-1)], ["05:00", "23:30"]);
  assert.deepEqual(slotsLeft(SAT, at("22:47")), ["23:00", "23:30"]); // late in the evening there is still a choice
  assert.equal(slotsLeft(SAT, at("16:30"))[0], "17:00");
  assert.deepEqual(slotsLeft(SAT, at("23:30")), []);
  assert.deepEqual(slotsLeft("2026-12-27", at("23:50")), SLOTS);
  assert.deepEqual(slotsLeft("2026-12-25", at("09:00")), []);
  assert.deepEqual(["11:30", "12:00", "16:30", "17:00"].map(partOfDay), ["Morning", "Afternoon", "Afternoon", "Evening"]);
});

test("slots are said the way people say them, in both languages", () => {
  const said = ["05:00", "11:30", "12:00", "12:30", "16:30", "23:30"].map(timeText);
  assert.deepEqual(said, ["5 to 5:30 AM", "11:30 AM to 12 PM", "12 to 12:30 PM", "12:30 to 1 PM", "4:30 to 5 PM", "11:30 PM to 12 AM"]);
  assert.deepEqual(said.map((x) => tr("ar", x)), ["5 إلى 5:30 صباحًا", "11:30 صباحًا إلى 12 ظهرًا", "12 إلى 12:30 ظهرًا", "12:30 إلى 1 ظهرًا", "4:30 إلى 5 مساءً", "11:30 إلى 12 ليلًا"]);
  for (const x of SLOTS) assert.ok(!/[A-Za-z]/.test(tr("ar", timeText(x))), x);
  assert.equal(timeText("Sunset"), "sunset"); // booked in the old app
});

test("the first times offered are the ones with the best light, and they exist all year", () => {
  assert.ok(Math.abs(sunset("2026-12-26") - (17 * 60 + 40)) < 6 && Math.abs(sunset("2026-06-21") - (19 * 60 + 16)) < 6);
  assert.deepEqual(bestSlots(SAT, SPOTS[0].light), ["16:00", "16:30", "17:00"]); // Tal Moreeb, late afternoon
  for (const s of SPOTS) for (let m = 1; m <= 12; m++) {
    const three = bestSlots(`2026-${String(m).padStart(2, "0")}-15`, s.light);
    assert.ok(three.every((x) => SLOTS.includes(x)) && new Set(three).size === 3, `${s.id}, month ${m}: ${three}`);
  }
});

test("a booking's moment comes on its day, at its time, and a slot ends after half an hour", () => {
  assert.equal(timeHasCome(SAT, "Now", at("09:00")), true);
  assert.equal(timeHasCome(SAT, "16:30", at("16:29")), false);
  assert.equal(timeHasCome(SAT, "16:30", at("16:30")), true);
  assert.equal(timeHasCome(SAT, "Sunset", at("09:00")), false); // booked in the old app
  assert.equal(timeHasCome("2026-12-27", "05:00", at("23:00")), false);
  assert.equal(minutesUntil(SAT, "16:30", at("15:30")), 60);
  assert.equal(minutesUntil("2026-12-27", "05:00", at("23:00")), 360);
  assert.deepEqual(["16:59", "17:00"].map((t) => slotOver(SAT, "16:30", at(t))), [false, true]);
  assert.equal(slotOver(SAT, "Now", at("23:59")), false);
});

test("the soonest booking comes first", () => {
  const list = [["2026-12-27", "05:00"], [SAT, "16:30"], [SAT, "Sunset"], [SAT, "Now"], [SAT, "09:00"]].map(([day, part]) => ({ day, part }));
  assert.deepEqual(list.sort(bySoonest).map((x) => x.part), ["Now", "09:00", "Sunset", "16:30", "05:00"]);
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
  const later = { status: "waiting", job: null, day: "2026-12-27", part: "16:30" };
  assert.equal(says(later), "finding");
  assert.equal(says({ ...later, status: "accepted", accepted: true }), "booked");
  assert.equal(says({ ...later, status: "accepted", accepted: true, day: SAT }), "coming"); // the day has come
  assert.equal(says({ ...later, hasCode: false }), "needs-car"); // booked in the old app, which asked for the plate on the day
});

test("a time that went by without photos is over", () => {
  assert.equal(says({ bookedAt: at("10:00") - 864e5 - 1 }, "10:00"), "passed");
  assert.equal(says({ day: "2026-12-25", part: "16:30" }), "passed");
  assert.equal(says({ part: "10:30" }, "10:59"), "finding");
  assert.equal(says({ part: "10:30" }, "11:00"), "passed"); // nobody accepted in time
  assert.equal(says({ part: "10:30", job: "accepted", accepted: true }, "11:20"), "coming"); // a photographer who is late still counts
  assert.equal(says({ job: null }), "passed"); // a code from the old app that nobody was asked about
});

test("one, two or three photographers, said in a few words", () => {
  const says = (l: "en" | "ar", n: string[]) => people((s, v) => tr(l, s, v), n);
  assert.deepEqual([["Hamdan"], ["Hamdan", "Noura"], ["Hamdan", "Noura", "Saeed"]].map((n) => says("en", n)), ["Hamdan", "Hamdan and Noura", "3 photographers"]);
  assert.equal(says("ar", ["حمدان", "نورة"]), "حمدان ونورة");
});

test("how far the car is, and which way", () => {
  const t = (s: string) => s, here = { lat: 22.97761, lon: 53.78686 };
  assert.equal(fromYou(t, here, { lat: 22.97985, lon: 53.78929 }), "350 m north-east of you");
  assert.equal(fromYou(t, here, { lat: 22.97761, lon: 53.77516 }), "1.2 km west of you");
  assert.equal(fromYou(t, here, { lat: 22.97765, lon: 53.7869 }), "Right next to you");
  assert.equal(tr("ar", "350 m north-east of you"), "على بُعد 350 م شمال شرق موقعك");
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
