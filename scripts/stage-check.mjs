// Demo-day check: runs the live site from start to finish as a team test (?t=internal, made-up plate, example.com
// emails) in WebKit at iPhone 15 size, and prints PASS or FAIL for each step with the time it took.
// Usage: npm run stage-check            (needs: npx playwright install webkit, once)
// Exit code 0 only if every line passes.
import { chromium, webkit, devices } from "playwright";
import { createRequire } from "node:module";
import { existsSync, openSync, readSync, closeSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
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
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(34)} ${secs.padStart(6)} s  ${note}`);
  return ok;
}

const b = await (process.env.ENGINE === "chromium" ? chromium : webkit).launch();  // ENGINE=chromium on a Linux runner, where Stripe does not load in WebKit
const mk = async () => { const c = await b.newContext({ ...devices["iPhone 15"] });
  await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} });  // skip the first-open language question
  return c.newPage(); };
const D = await mk(), P = await mk();
globalThis.failShot = async (name) => { const { mkdirSync } = await import("node:fs"); mkdirSync("out", { recursive: true });
  await D.screenshot({ path: `out/FAIL-${name.replace(/\W+/g, "-")}-driver.png` }); };
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name);
  await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check();
  await btn(p, "Continue").click();
}
let code = "";
let uploadedAt = 0;

console.log(`Moreeb Shots stage check, ${BASE}, ${new Date().toLocaleString("en-GB", { timeZone: "Asia/Dubai" })} Dubai\n`);
await line("Home page opens", async () => {
  const r = await D.goto(BASE + "/?t=internal", { waitUntil: "networkidle" });
  if (!r || r.status() !== 200) throw new Error(`status ${r?.status()}`);
  await D.getByText("Tal Moreeb, Liwa").filter({ visible: true }).first().waitFor({ timeout: 10000 });
});
const gotCode = await line("Driver gets a code", async () => {
  await signup(D, "/driver/new", "Stage Check Driver", "stage.driver@example.com");
  await typePlate(D, PLATE);
  await D.locator("input[type=checkbox]:visible").last().check();
  await btn(D, "Get my code").click();
  await D.locator("#colour").waitFor({ timeout: 20000 });
  code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0];
  if (!D.url().endsWith(`/driver/code?code=${code}`)) throw new Error(`the code page is at ${D.url()}`);
  return code;
});
await line("Photographer goes on duty", async () => {
  await signup(P, "/photographer/new", "Stage Check Photographer", "stage.photographer@example.com");
  await btn(P, "Get a photographer code").click();
  await btn(P, "Start shooting").waitFor({ timeout: 30000 });
  await btn(P, "Start shooting").click();
  await P.fill("#duty-name", "Saeed");
  await P.locator("[role=switch]:visible").first().click();
  await P.getByText("You are on duty").filter({ visible: true }).waitFor({ timeout: 15000 });
});
await line("Driver asks for a photographer", async () => {
  if (!gotCode) throw new Error("no code");
  await D.fill("#colour", "White");
  await D.fill("#model", "Land Cruiser");
  await btn(D, "Request a photographer").click();
  await D.getByText("Waiting for a photographer").filter({ visible: true }).first().waitFor({ timeout: 20000 });
});
await line("Photographer accepts", async () => {
  await P.getByText(code).filter({ visible: true }).first().waitFor({ timeout: 30000 });
  await P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first().click();
  await P.getByText(PLATE).filter({ visible: true }).first().waitFor({ timeout: 20000 });
  await D.getByText("accepted").filter({ visible: true }).first().waitFor({ timeout: 20000 });
});
await line("Upload 2 photos", async () => {
  await btn(P, "Start shooting").click().catch(() => {});
  await sleep(1000);
  await btn(P, "Upload photos").click();
  await P.locator("main:visible input[type=file]").setInputFiles([IMG + "suv-madeup.jpg", IMG + "two-cars-madeup.jpg"]);
  await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
  await P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first().click();
  await P.waitForFunction(() => /\d+ photos? sent to/.test(document.body.innerText), null, { timeout: 180000 });
  uploadedAt = Date.now();
  if (await P.locator("#fb-wrong").count()) await btn(P, "Not now").click().catch(() => {});
  await btn(P, "Mark as done").click().catch(() => {});
});
await line("Other cars erased, photos ready", async () => {
  if (!uploadedAt) throw new Error("no upload");
  await D.locator("a").filter({ hasText: "See your photos" }).waitFor({ timeout: 6 * 60 * 1000 });
  return `${Math.round((Date.now() - uploadedAt) / 1000)} s after upload`;
});
await line("Gallery shows the photos", async () => {
  const g = await D.evaluate(async (c) => (await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json()), code);
  await D.locator("a").filter({ hasText: "See your photos" }).click();
  await D.locator('img[alt="Your car on the dune"]:visible').first().waitFor({ timeout: 20000 });
  if (!g.photos?.length) throw new Error("no photo shown");
  return `${g.photos.length} shown, ${g.held ?? 0} held (car not found), ${g.waiting ?? 0} waiting`;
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
const barClear = (p, name) => p.evaluate((n) => { // the button is on screen and above the floating bar, without scrolling
  const bar = [...document.querySelectorAll(".ios-tabbar")].find((e) => e.offsetParent !== null || e.getClientRects().length).getBoundingClientRect();
  const el = [...document.querySelectorAll("button, a")].find((e) => e.getClientRects().length && new RegExp(n).test(e.textContent.trim())); if (!el) return "not found";
  const r = el.getBoundingClientRect(); return scrollY === 0 && r.top >= 0 && r.bottom <= bar.top ? "" : `scroll ${scrollY}, bottom ${Math.round(r.bottom)}, bar ${Math.round(bar.top)}`; }, name);
await line("Back returns to the code", async () => {
  await btn(D, "Cancel").click(); await sleep(500);
  const back = async (want) => { await D.locator(".ios-nav button.ios-plain:visible").first().click(); await D.waitForURL((u) => (u.pathname + u.search) === want, { timeout: 10000 }); await sleep(400); };
  await back(`/driver/request?code=${code}`);
  await back(`/driver/code?code=${code}`);
  await back("/driver");
});
await line("Book button above the bar", async () => {
  await D.goto(BASE + "/book", { waitUntil: "networkidle" });
  await D.locator("button[aria-pressed]:visible").nth(2).click();
  await btn(D, "Sunset").click();
  await D.fill("#b-colour", "White"); await D.fill("#b-model", "Land Cruiser");
  await D.evaluate(() => (document.activeElement?.blur(), scrollTo(0, 0))); await sleep(300);
  const why = await barClear(D, "^Book (Sat|Sun)");
  if (why) throw new Error(why);
  return "not booked, only checked";
});
await line("Settings pages", async () => {
  await D.goto(BASE + "/settings", { waitUntil: "networkidle" });
  for (const t of ["Language", "Appearance", "Take the photos myself", "How it works", "Privacy", "Report a problem"]) await D.getByText(t, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 8000 });
  await P.goto(BASE + "/photographer/settings", { waitUntil: "networkidle" });
  for (const t of ["Switch to driver", "Switch code"]) await P.getByText(t, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 8000 });
  return "driver and photographer";
});
await line("QR sign points to /driver/new", async () => {
  const Q = await mk();
  await Q.goto(BASE + "/qr", { waitUntil: "networkidle" });
  await Q.locator('img[alt="QR code: get a code"]').waitFor({ timeout: 15000 });
  // Read the QR code the way a phone camera would: decode the image on the page.
  await Q.addScriptTag({ path: require.resolve("jsqr/dist/jsQR.js") });
  const text = await Q.evaluate(() => {
    const img = document.querySelector('img[alt="QR code: get a code"]');
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    return window.jsQR(d.data, c.width, c.height)?.data ?? null;
  });
  if (text !== "https://moreeb-shots.abuqamar.dev/driver/new") throw new Error(`QR reads ${text}`);
  const r = await Q.goto(BASE + "/driver/new", { waitUntil: "domcontentloaded" });
  if (r?.status() !== 200) throw new Error(`/driver/new status ${r?.status()}`);
  return "encodes https://moreeb-shots.abuqamar.dev/driver/new, opens 200";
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
console.log(`\n${failed ? `FAIL: ${failed} of ${rows.length} lines` : `PASS: all ${rows.length} lines`}, ${((Date.now() - t0) / 1000).toFixed(0)} s in total. Test code ${code || "none"} (team test).`);
process.exit(failed ? 1 : 0);
