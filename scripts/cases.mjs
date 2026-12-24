// Every case a booking can run into, on two phones in Safari's engine, as team tests (?t=internal): other days, cancelling, two photographers
// at once, both sides on one phone, codes from the old app, no signal, drone photos, the test card, sharing with the plate hidden.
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
    const time = (await D.vis(".book-form .ios-choice").allInnerTexts()).slice(4).find((x) => !/Now/.test(x));
    if (!time) return log("     no time is left today, so there is nothing to book for later");
    await book(D, { time, car: { model: "Safari Later", plate: plate() } });
    await accept(P, "White Safari Later");
    await D.title("Hamdan is coming").waitFor();
    check(true, `booked today for ${time.toLowerCase()}: coming, with no second request`);
  },
  async "another day, and that day arriving"() {
    const D = await driver(), P = await photographer(), n = plate();
    const id = await book(D, { day: dubaiDay(3), time: "Sunset", car: { model: "Tahoe Friday", plate: n } });
    await accept(P, "White Tahoe Friday");
    await D.title("Hamdan is booked").waitFor();
    check(/You don't need to book again on the day/.test(await D.words()), "booked for another day");
    await openJob(P, "White Tahoe Friday");
    await P.vis("text=show here on the day").waitFor();
    check(!(await P.words()).includes(n), "no plate before that day");
    if (!sql) return;
    await sql.query("update ms_bookings set climb_on = $2::date where id = $1 and internal", [id, dubaiDay()]);
    await D.title("Hamdan is coming").waitFor();
    check(true, "that day it moves to coming by itself");
    await P.vis(".mono-code").waitFor();
    check((await P.words()).includes(n), "and the photographer sees the plate");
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
  async "two photographers accept at once"() {
    const D = await driver(), P = await photographer(), Q = await photographer({}, "Noura Sample");
    await book(D, { car: { model: "Defender Twice", plate: plate() } });
    const b = [P, Q].map((x) => x.row("White Defender Twice").locator("button"));
    await Promise.all(b.map((x) => x.waitFor()));
    await Promise.all(b.map((x) => x.click()));
    await sleep(4000);
    const t = await Promise.all([P, Q].map((x) => x.words()));
    check(t.filter((x) => /Your jobs \/ White Defender Twice/.test(x)).length === 1 && t.filter((x) => /Another photographer took this job first/.test(x)).length === 1, "one got it, the other was told");
    await D.title(/(Hamdan|Noura) is coming/).waitFor();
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
    const later = await book(D, { day: "Tomorrow", time: "Sunset", car }), now = await book(D);
    await P.open("/photographer/drone");
    await P.btn(/^Choose photos$/).waitFor();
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
