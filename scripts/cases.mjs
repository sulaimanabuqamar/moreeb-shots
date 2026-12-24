// Every case a booking can run into, on phones in Safari's engine, as team tests (?t=internal): half hours on other days, cancelling, four
// photographers for three places, live location, both sides on one phone, codes from the old app, no signal, drone photos, the test card,
// sharing with the plate hidden.
// The photo job is the real one. Usage: node --env-file=.env.local scripts/cases.mjs [part of a case's name]
// The keys in .env.local are only used to move a test booking to another day and to leave a code the way the old app did; without them
// those steps are skipped. Afterwards: node --env-file=.env.local scripts/clean-team-tests.mjs
import { neon } from "@neondatabase/serverless";
import { put } from "@vercel/blob";
import { DRONE, LIVE, PHOTOS, PLATE, SITE, accept, book, bookingNow, browser, check, close, driver, dubaiDay, log, openJob, pay, phone, photographer, processed, send, signUp, sleep } from "./phones.mjs";

const only = process.argv[2] ?? "";
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
const SE = { w: 375, h: 667 }, MAX = { w: 430, h: 932 };
const plate = () => `DUBAI K ${10000 + Math.floor(Math.random() * 89999)}`; // made up, a new one for each case
const codeOf = async (id) => (await sql.query("select code from ms_bookings where id = $1", [id]))[0].code;

const CASES = {
  async "today for later"() {
    const D = await driver(SE), P = await photographer(MAX);
    await D.open("/book?spot=moreeb");
    await D.vis("text=What time?").waitFor();
    const left = await D.locator("main:visible .ios-date select option:not([disabled])").evaluateAll((l) => l.map((o) => ({ time: o.value, says: o.textContent })));
    log(`     offered: ${(await D.vis(".book-form [aria-label='What time?'] button").allInnerTexts()).join(", ")}, and ${left.length} half hours in the list`);
    if (!left.length) return log("     no half hour is left today, so there is nothing to book for later");
    await book(D, { time: left[0].time, car: { model: "Safari Later", plate: plate() } });
    await accept(P, "White Safari Later");
    check((await P.job("White Safari Later").innerText()).includes(left[0].says), `the photographer's card says ${left[0].says}`);
    await D.title("Hamdan is coming").waitFor();
    check(true, `booked today for ${left[0].says}: coming, with no second request`);
  },
  async "another day, and that day arriving"() {
    const D = await driver(), P = await photographer(), n = plate();
    const id = await book(D, { day: dubaiDay(3), time: "16:30", car: { model: "Tahoe Friday", plate: n } });
    await accept(P, "White Tahoe Friday");
    await D.title("Hamdan is booked").waitFor();
    check(/You don't need to book again on the day/.test(await D.words()), "booked for another day");
    const card = await P.job("White Tahoe Friday").innerText();
    check(card.includes(n) && /4:30 to 5 PM/.test(card) && /Tal Moreeb/.test(card), `the card has the plate, the half hour and the place: ${card.replace(/\n+/g, " / ")}`);
    await openJob(P, "White Tahoe Friday");
    await P.vis("text=shows here on the day").waitFor();
    check(!(await P.locator("main:visible input[type=file]").count()), "no photos can be added before that day");
    if (!sql) return;
    await sql.query("update ms_bookings set climb_on = $2::date where id = $1 and internal", [id, dubaiDay()]);
    await D.title("Hamdan is coming").waitFor();
    check(true, "that day it moves to coming by itself");
    await P.btn(/^Add photos$/).waitFor();
    check(true, "and the photographer can add photos");
  },
  async "cancel before and after a photographer accepts"() {
    const D = await driver(SE), P = await photographer(), car = { model: "Bronco Cancel", plate: plate() };
    await book(D, { car });
    await P.row("White Bronco Cancel").waitFor();
    const cancel = async () => (await D.btn(/^Cancel this booking$/).click(), await D.btn(/^Cancel booking$/).click());
    await cancel();
    await D.vis("text=You have no bookings yet.").waitFor();
    await sleep(6000);
    check(!/Bronco Cancel/.test(await P.words()), "cancelled before: the photographer sees it disappear");
    await book(D);
    await accept(P, "White Bronco Cancel");
    await openJob(P, "White Bronco Cancel");
    await P.vis(".mono-code").waitFor();
    await D.title("is taking your photos").waitFor();
    await cancel();
    await P.title("This job is gone").waitFor();
    check(true, "cancelled after: the photographer's page says so");
  },
  async "four photographers for three places, at once"() {
    const D = await driver(), four = [];
    for (const name of ["Hamdan Sample", "Noura Sample", "Khalid Sample", "Mariam Sample"]) four.push(await photographer({}, name));
    const id = await book(D, { car: { model: "Defender Four", plate: PLATE } });
    const b = four.map((x) => x.row("White Defender Four").locator("button"));
    await Promise.all(b.map((x) => x.waitFor()));
    await Promise.all(b.map((x) => x.click()));
    await D.title("3 photographers are coming").waitFor();
    await sleep(3000);
    const has = await Promise.all(four.map((x) => x.job("White Defender Four").count())), late = four[has.indexOf(0)], in3 = four.filter((x, i) => has[i]);
    check(in3.length === 3 && /3 photographers already have this job/.test(await late.words()), "three got it, the fourth was told");
    check(/2 other photographers are going too/.test(await in3[0].job("White Defender Four").innerText()), "each sees how many others go");
    await D.shot("three-coming");
    // two of them send one photo each: the driver sees whose is whose, and buys from one
    for (const [i, x] of in3.slice(0, 2).entries()) {
      await openJob(x, "White Defender Four");
      await send(x, PHOTOS[i]);
    }
    const r = await processed(D, id, 2);
    check(r.ready === 2, `${r.ready} photos ready, ${r.held} held`);
    await D.title("Your photos are ready").waitFor();
    await D.btn(/^See my photos$/).click();
    await D.vis("text=/^Photo by /").nth(1).waitFor({ timeout: 60000 }); // the page looks for new photos every 15 seconds
    const by = (await D.vis("text=/^Photo by /").allInnerTexts()).map((x) => x.match(/^Photo by (\w+), who gets AED 20$/)?.[1]);
    check(by.length === 2 && by[0] && by[1] && by[0] !== by[1], `each photo says who took it and what they get: ${by.join(", ")}`);
    await D.shot("photos-by");
    await toLivePayments(D);
    await D.reload();
    await D.btn(/^Buy this photo$/).click();
    await pay(D);
    for (const x of in3.slice(0, 2)) {
      await x.btn(/^Done$/).click();
      await x.tab("Earnings");
      await x.title("Earnings").waitFor();
    }
    await sleep(3000);
    const paid = (await Promise.all(in3.slice(0, 2).map((x) => x.words()))).map((x) => /AED 20/.test(x));
    check(paid.filter(Boolean).length === 1, "AED 20 went to the one who took that photo, and nothing to the other");
  },
  async "live location"() {
    const D = await driver({ at: { latitude: 22.9806, longitude: 53.7892, accuracy: 8 } }), P = await photographer({ at: { latitude: 22.9784, longitude: 53.7865 } }, "Hamdan Sample");
    await book(D, { car: { model: "Raptor Live", plate: plate() } });
    check(!(await D.btn(/^Share my live location$/).count()), "nothing to share before a photographer accepts");
    await accept(P, "White Raptor Live");
    await D.btn(/^Share my live location$/).click();
    await D.btn(/^15 minutes$/).click();
    await D.vis("text=Sharing your live location").waitFor();
    check(/Only Hamdan can see it/.test(await D.words()), "the driver sees until when, and who can see it");
    await P.job("Live location until").waitFor();
    await openJob(P, "White Raptor Live");
    await P.vis(".car-map .t-headline").waitFor();
    const before = await P.vis(".car-map .t-headline").innerText();
    await P.waitForFunction(() => [...document.querySelectorAll(".car-map .leaflet-tile")].some((i) => i.complete && i.naturalWidth), null, { timeout: 15000 }).catch(() => log("     no map pictures"));
    await P.shot("live-map");
    check(/^\d+ m .* of you$/.test(before), `the photographer sees the car: ${before}`);
    await D.context().setGeolocation({ latitude: 22.9846, longitude: 53.7935, accuracy: 8 });
    await P.waitForFunction((was) => { const e = [...document.querySelectorAll(".car-map .t-headline")].find((x) => x.offsetParent); return e && e.innerText !== was; }, before, { timeout: 40000 });
    check(true, `the car moved: ${await P.vis(".car-map .t-headline").innerText()}`);
    await D.vis(".duty button", { hasText: "Stop" }).click();
    await P.vis(".car-map").waitFor({ state: "detached", timeout: 20000 });
    check(true, "Stop takes the car off the photographer's map");
    if (sql) check(!(await sql.query("select 1 from ms_live l join ms_bookings b on b.code = l.code where b.user_id = $1", [await D.evaluate(() => localStorage.getItem("ms_uid"))])).length, "and the point is deleted");
  },
  async "both sides on one phone, then sharing with the plate hidden"() {
    const X = await driver({}, "Omar Sample"), id = await book(X, { car: { model: "Patrol Both", plate: PLATE } });
    await X.tab("Settings");
    await X.btn(/^Switch to photographer$/).click();
    await X.vis("text=Turn it on to get jobs.").waitFor();
    check(true, "switched without signing up again");
    await X.vis("[role=switch]").click();
    await X.vis("text=Drivers can book you, Omar.").waitFor();
    await X.note();
    await accept(X, "White Patrol Both");
    await openJob(X, "White Patrol Both");
    await X.vis(".mono-code").waitFor();
    const at = await send(X, PHOTOS[0]);
    await X.btn(/^Done$/).click();
    await X.tab("Settings");
    await X.btn(/^Switch to driver$/).click();
    await X.tab("Bookings");
    await X.row("1 photo is ready").waitFor({ timeout: 6 * 60e3 });
    log(`     ready ${((Date.now() - at) / 1000).toFixed(1)} s after sending`);
    await X.row("1 photo is ready").click();
    await X.btn(/^See my photos$/).click();
    await X.btn(/^Buy this photo$/).waitFor();
    await toLivePayments(X);
    await X.reload();
    await X.btn(/^Buy this photo$/).click();
    await pay(X);
    check(true, "one person did both sides, up to a bought photo");
    await X.btn(/^Share$/).click();
    await X.vis("text=Share this photo").waitFor();
    check((await X.vis(".ios-sheet [role=switch]").getAttribute("aria-checked")) === "true", "Hide my plate is on");
    await X.evaluate(() => { navigator.share = async (d) => void (window.__shared = d.url); });
    await X.btn(/^Share link$/).click();
    await X.waitForFunction(() => window.__shared, null, { timeout: 60000 });
    const N = await phone(), url = await X.evaluate(() => window.__shared);
    await N.goto(url.replace(/^https?:\/\/[^/]+/, SITE));
    await N.waitForFunction(() => [...document.images].some((i) => i.naturalWidth > 600), null, { timeout: 30000 });
    await N.shot("shared");
    check(!/MS-|47213|Omar|Dubai/.test(await N.words()), "the shared page has no code, plate or name (look at shared.png for the plate in the photo)");
    void id;
  },
  async "a phone with codes from the old app"() {
    if (!process.env.BLOB_READ_WRITE_TOKEN || !sql) return log("     needs the keys");
    const code = "MS-" + Array.from({ length: 4 }, () => "ABCDEFGHJKMNPQRTUVWXYZ2346789"[Math.floor(Math.random() * 29)]).join("");
    const o = { access: "private", contentType: "application/json", addRandomSuffix: false };
    await put(`codes/${code}.json`, JSON.stringify({ code, consentAt: new Date().toISOString(), consentVersion: 4, removeOthers: true }), o);
    await put(`plates/${code}.json`, JSON.stringify({ plate: "DUBAI K 30418" }), { ...o, ttlDays: 3 });
    const D = await phone();
    await D.addInitScript((c) => localStorage.setItem("ms_codes", JSON.stringify([c])), code);
    await D.open("/driver");
    await signUp(D, "Old Phone");
    await D.vis(".map-card .ios-btn").waitFor();
    await D.note();
    await D.tab("Bookings");
    await D.vis("a.ios-row").first().waitFor();
    const t = await D.words();
    check(/Done \/ Today, Tal Moreeb/.test(t) && !/MS-/.test(t), "the old code is a past booking, and no code shows");
    for (const [from, want] of [["/driver/new", "/driver"], ["/hotspots", "/driver"], ["/album", "/photos"], [`/driver/code?code=${code}`, "/booking"], [`/c/${code}`, `/c/${code}`], ["/photographer/new", "/photographer"]]) {
      await D.goto(SITE + from);
      await D.vis("h1, .map-card").first().waitFor();
      check(new URL(D.url()).pathname === want, `${from.replace(code, "MS-...")} opens ${want.replace(code, "MS-...")}`);
    }
  },
  async "no signal on the map"() {
    const D = await phone(SE);
    await D.route("**/tile.openstreetmap.org/**", (r) => r.abort());
    await D.open("/driver");
    await signUp(D, "No Signal");
    await D.note();
    await D.vis(".spot-pin .name").nth(4).waitFor();
    await D.vis(".spot-pin .name", { hasText: "Dhafeer Fort" }).tap();
    await D.vis(".map-card .t-title2", { hasText: "Dhafeer Fort" }).waitFor();
    check(true, "all 5 places show on the drawn map and can be picked");
    await D.shot("no-signal");
  },
  async "drone photos with a later booking on the same plate"() {
    const D = await driver(), P = await photographer(), car = { model: "Drone Twice", plate: DRONE.plate };
    const later = await book(D, { day: "Tomorrow", time: "17:00", car }), now = await book(D);
    await P.btn(/^Add drone photos$/).waitFor(); // on the Jobs page, with no job accepted
    const at = await send(P, DRONE.photo), b = await processed(D, now);
    log(`     sorted ${((Date.now() - at) / 1000).toFixed(0)} s after sending`);
    check(b.ready === 1, "today's drone photo went to today's booking");
    const l = await bookingNow(D, later);
    check(l.state === "finding" && !l.photos && !l.ready, "tomorrow's booking is untouched");
    if (sql) check((await codeOf(later)) !== (await codeOf(now)), "each booking has its own code, never shown");
  },
  async "paying with the test card, and what the photographer earns"() {
    const D = await driver(), P = await photographer();
    await toLivePayments(D);
    await book(D, { car: { model: "Patrol Card", plate: PLATE } });
    await accept(P, "White Patrol Card");
    await openJob(P, "White Patrol Card");
    await P.vis(".mono-code").waitFor();
    await send(P, PHOTOS[0]);
    await D.title("Your photos are ready").waitFor({ timeout: 6 * 60e3 });
    await D.btn(/^See my photos$/).click();
    await D.btn(/^Buy this photo$/).click();
    await sleep(4000);
    await D.shot("card-sheet");
    await pay(D);
    await D.shot("card-paid");
    check(true, "paid with the test card, and the photo opens without a watermark");
    await P.btn(/^Done$/).click();
    await P.vis("text=/AED 20/").first().waitFor();
    await P.tab("Earnings");
    await P.vis("text=White Patrol Card").waitFor();
    check(!/MS-/.test(await P.words()), "the photographer sees AED 20, and the car in Earnings");
  },
};

/** Stripe's test keys are only set on the live site. A copy elsewhere lets the live site take the test payment: same database, same photos.
 *  PAY=demo leaves the copy's own "Confirm demo purchase". */
async function toLivePayments(p) {
  if (SITE === LIVE || process.env.PAY === "demo") return;
  await p.route("**/api/pay", async (r) => {
    const q = r.request(), a = await fetch(`${LIVE}/api/pay`, { method: q.method(), headers: { "content-type": "application/json" }, body: q.postData() ?? undefined });
    await r.fulfill({ status: a.status, contentType: "application/json", body: await a.text() });
  });
}

for (const [name, run] of Object.entries(CASES)) {
  if (!name.includes(only)) continue;
  log(name);
  try {
    await run();
  } catch (e) {
    check(false, String(e.message).split("\n").slice(0, 3).join(" ").slice(0, 300));
    let i = 0;
    for (const p of (await browser()).contexts().flatMap((c) => c.pages())) await p.screenshot({ path: `${process.env.OUT || "out"}/FAIL-${name.replace(/\W+/g, "-").slice(0, 30)}-${++i}.png` }).catch(() => {});
  }
  const bad = (await browser()).contexts().flatMap((c) => c.pages()).flatMap((p) => p.errors ?? []);
  if (bad.length) check(false, `errors on the page: ${[...new Set(bad)].join(" | ").slice(0, 400)}`);
  for (const c of (await browser()).contexts()) await c.close().catch(() => {});
}
await close();
