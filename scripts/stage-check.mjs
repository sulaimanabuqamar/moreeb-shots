// Demo-day check: runs the live site from start to finish as a team test (?t=internal, made-up plate, example.com
// emails) in WebKit at iPhone 15 size, and prints PASS or FAIL for each step with the time it took.
// Usage: npm run stage-check            (needs: npx playwright install webkit, once)
// Exit code 0 only if every line passes.
import { chromium, webkit, devices } from "playwright";
import { createRequire } from "node:module";
import { existsSync, openSync, readSync, closeSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { noted } from "./phones.mjs";
import { typePlate } from "./plate-fields.mjs";

const require = createRequire(import.meta.url);
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const IMG = join(ROOT, "docs/demo-assets/");
const VIDEO = join(ROOT, "docs/deck/video/moreeb-shots-demo.mp4");
const PLATE = "DUBAI G 47213"; // made-up
const rows = [];
const t0 = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function line(name, fn) {
  const s = Date.now();
  let ok = false, note = "";
  try {
    note = (await fn()) || "";
    ok = true;
  } catch (e) {
    note = String(e?.message || e).split("\n")[0].slice(0, 120);
    try { await globalThis.failShot?.(name); } catch {}
  }
  const secs = ((Date.now() - s) / 1000).toFixed(1);
  rows.push({ name, ok, secs, note });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(33)} ${secs.padStart(6)} s  ${note}`);
  return ok;
}

const b = await (process.env.ENGINE === "chromium" ? chromium : webkit).launch({ executablePath: process.env.CHROME });  // ENGINE=chromium on a Linux runner, where Stripe does not load in WebKit
const mk = async () => { const c = await b.newContext({ ...devices["iPhone 15"], timezoneId: "Asia/Dubai" });
  await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} });
  return c.newPage(); };
const D = await mk(), P = await mk();
globalThis.failShot = async (name) => { const { mkdirSync } = await import("node:fs"); mkdirSync("out", { recursive: true });
  for (const [who, p] of [["driver", D], ["photographer", P]]) await p.screenshot({ path: `out/FAIL-${name.replace(/\W+/g, "-")}-${who}.png` }); };
const btn = (p, t) => p.locator("button:visible, a:visible, label:visible").filter({ hasText: t }).first();
const title = (p, t) => p.locator("h1:visible").filter({ hasText: t }).first();
const row = (p, t) => p.locator(".ios-row:visible").filter({ hasText: t }).first();
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name);
  await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check();
  await btn(p, "Continue").click();
}
/** Noted in out/team-accounts.jsonl, so clean-team-tests.mjs can remove what this check leaves behind. */
const note = async (p) => noted(await p.evaluate(() => ({ uid: localStorage.getItem("ms_uid"), pid: localStorage.getItem("ms_pid") })));
const CAR = "White Stage Check"; // a name no driver types, so the check never takes a job that isn't its own
let booking = ""; // the address of the driver's booking
let sentAt = 0;

console.log(`Moreeb Shots stage check, ${BASE}, ${new Date().toLocaleString("en-GB", { timeZone: "Asia/Dubai" })} Dubai\n`);
await line("Home page opens", async () => {
  const r = await D.goto(BASE + "/?t=internal", { waitUntil: "networkidle" });
  if (!r || r.status() !== 200) throw new Error(`status ${r?.status()}`);
  await D.getByText("Tal Moreeb, Liwa").filter({ visible: true }).first().waitFor({ timeout: 10000 });
});
await line("Driver signs up, the map opens", async () => {
  await signup(D, "/driver", "Stage Check Driver", "stage.driver@example.com");
  await btn(D, "Book a photographer here").waitFor({ timeout: 20000 });
  await note(D);
  await D.locator(".spot-pin .name:visible, .spot-label:visible").nth(4).waitFor({ timeout: 15000 });
  const live = await D.locator(".live-map:visible").count();
  if (live) await D.waitForFunction(() => [...document.querySelectorAll(".leaflet-tile")].some((i) => i.complete && i.naturalWidth), null, { timeout: 15000 }).catch(() => {});
  const tiles = await D.evaluate(() => [...document.querySelectorAll(".leaflet-tile")].filter((i) => i.complete && i.naturalWidth).length);
  return `5 places, ${tiles ? "map pictures loaded" : "drawn map (no map pictures)"}`;
});
await line("Photographer signs up, on duty", async () => {
  await signup(P, "/photographer", "Saeed Stage Check", "stage.photographer@example.com");
  await P.locator("[role=switch]:visible").first().click({ timeout: 20000 });
  await P.getByText("Drivers can book you, Saeed.").filter({ visible: true }).waitFor({ timeout: 15000 });
  await note(P);
});
await line("Driver books for now", async () => {
  await btn(D, "Book a photographer here").click();
  await btn(D, /^Book for now$/).click();
  await D.locator("#car-colour:visible").waitFor({ timeout: 15000 });
  await D.fill("#car-colour", "White");
  await D.fill("#car-model", "Stage Check");
  await typePlate(D, PLATE);
  await D.locator("form input[type=checkbox]:visible").last().check();
  await btn(D, "Save my car").click();
  await title(D, "Finding a photographer").waitFor({ timeout: 20000 });
  booking = new URL(D.url()).pathname + new URL(D.url()).search;
  if (!/^\/booking\?b=\d+$/.test(booking)) throw new Error(`the booking page is at ${D.url()}`);
  return "car and plate typed once";
});
await line("Photographer accepts", async () => {
  if (!booking) throw new Error("no booking");
  await row(P, CAR).locator("button").filter({ hasText: "Accept" }).click({ timeout: 30000 });
  const card = P.locator("a.job-card:visible").filter({ hasText: CAR }).first();
  await card.getByText(PLATE).waitFor({ timeout: 20000 });
  await card.click();
  await title(P, CAR).waitFor({ timeout: 20000 });
  await P.getByText(PLATE).filter({ visible: true }).first().waitFor({ timeout: 20000 });
  await title(D, /Saeed is (coming|taking your photos)/).waitFor({ timeout: 20000 });
  return "plate on the job's card, name shown to the driver";
});
await line("Photographer sends 2 photos", async () => {
  await P.locator("main:visible input[type=file]").setInputFiles([IMG + "suv-madeup.jpg", IMG + "two-cars-madeup.jpg"]);
  await btn(P, /^Send 2 photos$/).click({ timeout: 90000 });
  await P.getByText("2 photos sent").filter({ visible: true }).first().waitFor({ timeout: 180000 });
  sentAt = Date.now();
});
await line("Other cars erased, photos ready", async () => {
  if (!sentAt) throw new Error("nothing was sent");
  await title(D, "Your photos are ready").waitFor({ timeout: 6 * 60 * 1000 });
  return `${Math.round((Date.now() - sentAt) / 1000)} s after sending`;
});
await line("Driver sees the photos", async () => {
  const g = await D.evaluate(async () => {
    const q = new URLSearchParams({ uid: localStorage.getItem("ms_uid"), b: new URLSearchParams(location.search).get("b") });
    return (await (await fetch("/api/bookings?" + q, { cache: "no-store" })).json()).booking;
  });
  await btn(D, "See my photos").click();
  await D.locator('img[alt="Your car on the dune"]:visible').first().waitFor({ timeout: 20000 });
  if (!g?.ready) throw new Error("no photo shown");
  return `${g.ready} shown, ${g.held} of them as taken (car not found), ${g.waiting} waiting`;
});
await line("Payment sheet, Stripe test mode", async () => {
  // The review is asked after buying or downloading, never over photos that haven't been bought yet.
  await sleep(7000);
  if (await D.getByText("How were your photos?").filter({ visible: true }).count()) throw new Error("the review covered the photos");
  const pay = await D.evaluate(async () => (await (await fetch("/api/pay", { cache: "no-store" })).json()));
  if (!pay.enabled || !pay.test) throw new Error(`pay enabled=${pay.enabled} test=${pay.test}`);
  await btn(D, "Buy this photo").click();
  await D.getByText("Test payment, no money moves.", { exact: true }).filter({ visible: true }).waitFor({ timeout: 15000 });
  await sleep(3000);
  const sc = D.getByText("Pay with a test card instead").filter({ visible: true });
  if (await sc.count()) await sc.click();
  await D.frameLocator('iframe[title*="Secure payment input"]').first().locator('input[name="number"]').waitFor({ timeout: 30000 });
  return "card field loaded, nothing paid";
});
await line("Back returns to the booking", async () => {
  if (await btn(D, /^Cancel$/).count()) await btn(D, /^Cancel$/).click(); // the payment sheet
  await sleep(500);
  const back = async (want) => { await D.locator(".ios-nav button.ios-plain:visible").first().click(); await D.waitForURL((u) => (u.pathname + u.search).replace("?t=internal", "") === want, { timeout: 10000 }); await sleep(400); };
  await back(booking);
  await back("/driver");
  await D.locator("a.ios-tab:visible").filter({ hasText: "Bookings" }).click();
  await row(D, /photos? (is|are) ready/).waitFor({ timeout: 15000 });
  return "and Bookings lists it";
});
await line("Every later booking is 2 taps", async () => {
  await D.goto(BASE + "/book?spot=moreeb", { waitUntil: "networkidle" });
  await D.getByText("Dubai G 47213").filter({ visible: true }).first().waitFor({ timeout: 10000 }); // the car is remembered
  await D.locator(".book-form button[aria-pressed]:visible").nth(2).click();
  await D.locator(".ios-date select:visible").selectOption("16:30"); await sleep(300); // a half hour from the whole list
  const why = await D.evaluate(() => { // the button is on screen without scrolling
    const el = [...document.querySelectorAll("button")].find((e) => e.getClientRects().length && /^Book (Sat|Sun) .*, 4:30 to 5 PM$/.test(e.textContent.trim())); if (!el) return "no button naming the day and time";
    const r = el.getBoundingClientRect(); return scrollY === 0 && r.top >= 0 && r.bottom <= innerHeight ? "" : `scroll ${scrollY}, bottom ${Math.round(r.bottom)} of ${innerHeight}`; });
  if (why) throw new Error(why);
  return "not booked, only checked";
});
await line("Settings pages", async () => {
  await D.goto(BASE + "/settings", { waitUntil: "networkidle" });
  for (const t of ["Language", "Appearance", "Your car", "How it works", "Privacy", "Report a problem", "Switch to photographer"]) await D.getByText(t, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 8000 });
  await P.goto(BASE + "/photographer/settings", { waitUntil: "networkidle" });
  for (const t of ["Where can you work?", "Switch to driver"]) await P.getByText(t, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 8000 });
  return "driver and photographer";
});
await line("QR codes open the app", async () => {
  const Q = await mk();
  // Read a QR code the way a phone camera would: decode the image on the page.
  const read = (alt) => Q.evaluate((alt) => {
    const img = document.querySelector(`img[alt="${alt}"]`);
    const c = document.createElement("canvas");
    c.width = c.height = 640;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 640, 640);
    x.drawImage(img, 40, 40, 560, 560);
    const d = x.getImageData(0, 0, c.width, c.height);
    return window.jsQR(d.data, c.width, c.height)?.data ?? null;
  }, alt);
  // The QR slide and the printed code: the home page.
  await Q.goto(BASE + "/presentation/deck.html", { waitUntil: "load" });
  await Q.addScriptTag({ path: require.resolve("jsqr/dist/jsQR.js") });
  const slide = await read("QR code for moreeb-shots.abuqamar.dev");
  if (slide !== "https://moreeb-shots.abuqamar.dev") throw new Error(`the QR slide reads ${slide}`);
  const home = await Q.goto(slide.replace("https://moreeb-shots.abuqamar.dev", BASE), { waitUntil: "networkidle" });
  if (home?.status() !== 200) throw new Error(`the home page answers ${home?.status()}`);
  await btn(Q, "I'm a driver").waitFor({ timeout: 8000 });
  // The app's own sign at /qr opens the map.
  await Q.goto(BASE + "/qr", { waitUntil: "networkidle" });
  await Q.locator('img[alt="QR code: book a photographer"]').waitFor({ timeout: 15000 });
  await Q.addScriptTag({ path: require.resolve("jsqr/dist/jsQR.js") });
  const sign = await read("QR code: book a photographer");
  if (sign !== "https://moreeb-shots.abuqamar.dev/driver") throw new Error(`the sign reads ${sign}`);
  // Codes printed earlier: /driver (25 December) and /driver/new (before that).
  for (const path of ["/driver", "/driver/new"]) {
    const r = await Q.goto(BASE + path, { waitUntil: "domcontentloaded" });
    if (r?.status() !== 200 || new URL(Q.url()).pathname !== "/driver") throw new Error(`${path} opens ${Q.url()}, status ${r?.status()}`);
  }
  return "the QR slide opens the home page; the sign and the older codes open the map";
});
await line("Deck video file", async () => {
  if (!existsSync(VIDEO)) throw new Error("docs/deck/video/moreeb-shots-demo.mp4 missing");
  // Duration from the MP4 header (mvhd box), no ffprobe needed.
  const fd = openSync(VIDEO, "r");
  const size = statSync(VIDEO).size;
  const buf = Buffer.alloc(Math.min(size, 4 << 20));
  readSync(fd, buf, 0, buf.length, 0);
  let i = buf.indexOf("mvhd");
  let secs = NaN;
  if (i < 0) {
    const tail = Buffer.alloc(Math.min(size, 4 << 20));
    readSync(fd, tail, 0, tail.length, size - tail.length);
    i = tail.indexOf("mvhd");
    if (i >= 0) secs = dur(tail, i);
  } else secs = dur(buf, i);
  closeSync(fd);
  if (!(secs > 5)) throw new Error("could not read its length");
  return `${(size / 1e6).toFixed(1)} MB, ${secs.toFixed(1)} s`;
  function dur(b, i) {
    const v = b[i + 4];
    // after "mvhd": version + flags, creation, modification, timescale, duration (64-bit fields in version 1)
    return v === 1 ? Number(b.readBigUInt64BE(i + 28)) / b.readUInt32BE(i + 24) : b.readUInt32BE(i + 20) / b.readUInt32BE(i + 16);
  }
});
await b.close();
const failed = rows.filter((r) => !r.ok).length;
console.log(`\n${failed ? `FAIL: ${failed} of ${rows.length} lines` : `PASS: all ${rows.length} lines`}, ${((Date.now() - t0) / 1000).toFixed(0)} s in total. Team test, a made-up plate.`);
process.exit(failed ? 1 : 0);
