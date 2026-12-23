// The stage demo with toy cars, through the live job: driver plate A 47, photos of two toy cars (A 47 and K 90).
// Saves what the driver sees (preview) and the shared photo with the plate hidden, for checking by eye.
// Usage: node scripts/toy-live.mjs out
import { chromium, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "out";
const TOYS = decodeURIComponent(new URL("../docs/demo-assets/toys/", import.meta.url).pathname);
const FILES = (process.env.TOY_FILES || "t08.jpg,t10.jpg,t05.jpg,t01.jpg").split(",");  // set TOY_FILES=t08.jpg for one
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const mkctx = async () => { const c = await b.newContext({ ...devices["iPhone 15"] }); await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} }); return c; };
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name); await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(p, "Continue").click();
}
const P = await (await mkctx()).newPage(), D = await (await mkctx()).newPage();
await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com");
await btn(P, "Get a photographer code").click(); await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor();
await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com");
await typePlate(D, "A 47"); await D.locator("input[type=checkbox]:visible").last().check();
await btn(D, "Get my code").click(); await D.locator("#colour").waitFor().catch(async () => { await D.screenshot({ path: `${OUT}/plate-refused.png` }); throw new Error("plate A 47 refused"); });
const code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0];
await D.fill("#colour", "Blue"); await D.fill("#model", "Toy car");
await btn(D, "Request a photographer").click(); await D.getByText("Waiting for a photographer").filter({ visible: true }).waitFor();
await P.goto(BASE + "/photographer", { waitUntil: "networkidle" }); await P.getByText(code).filter({ visible: true }).first().waitFor({ timeout: 30000 });
await P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first().click();
await P.getByText("A 47").filter({ visible: true }).first().waitFor(); await btn(P, "Upload photos").click();
await P.locator("main:visible input[type=file]").setInputFiles(FILES.map((f) => TOYS + f));
await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
await P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first().click();
await P.waitForFunction(() => /\d+ photos? sent to/.test(document.body.innerText), null, { timeout: 300000 });
const t1 = Date.now();
let g0; const until = Date.now() + 8 * 60 * 1000;
do { await new Promise((r) => setTimeout(r, 5000)); g0 = await D.evaluate(async (c) => (await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json()), code); }
while (Date.now() < until && (g0.waiting || g0.photos.length + (g0.held || 0) < FILES.length));
await new Promise((r) => setTimeout(r, 8000));
const g = await D.evaluate(async (c) => (await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json()), code);
var res = { code, files: FILES, readyS: +((Date.now() - t1) / 1000).toFixed(1), shown: g.photos.length, held: g.held, waiting: g.waiting };
// buy the first shown photo with Stripe's test card, so it can be shared
if (g.photos.length) {
  await D.goto(`${BASE}/c/${code}`, { waitUntil: "networkidle" });
  try { await D.getByText("How were your photos?").filter({ visible: true }).waitFor({ timeout: 9000 }); await btn(D, "Not now").click(); } catch {}
  await btn(D, "Buy this photo").click(); await D.getByText("Test payment, no money moves.", { exact: true }).filter({ visible: true }).first().waitFor();
  await new Promise((r) => setTimeout(r, 3500));
  const sc = D.getByText("Pay with a test card instead").filter({ visible: true }); if (await sc.count()) await sc.click();
  const f = D.frameLocator('iframe[title*="Secure payment input"]').first();
  await f.locator('input[name="number"]').waitFor({ timeout: 30000 });
  await f.locator('input[name="number"]').fill("4242424242424242"); await f.locator('input[name="expiry"]').fill("12 / 30"); await f.locator('input[name="cvc"]').fill("123");
  if (await f.locator('input[name="postalCode"]').count()) await f.locator('input[name="postalCode"]').fill("12345");
  await btn(D, "Pay AED").click(); await D.getByText("Download photo").filter({ visible: true }).first().waitFor({ timeout: 60000 });
  res.bought = true;
}
const g2 = await D.evaluate(async (c) => (await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json()), code);
for (const [i, ph] of g2.photos.entries()) {
  if (!ph.sold) { /* preview only */ }
  const prev = await D.evaluate(async ({ c, id }) => { const r = await fetch(`/api/photo?code=${c}&id=${id}`); const b = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }, { c: code, id: ph.id });
  writeFileSync(`${OUT}/shown-${i + 1}.jpg`, Buffer.from(prev, "base64"));
  if (!ph.sold) continue;
  const full = await D.evaluate(async ({ c, id }) => { const r = await fetch(`/api/photo?code=${c}&id=${id}&kind=full`); const b = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { st: r.status, b: btoa(s) }; }, { c: code, id: ph.id });
  if (full.st === 200) writeFileSync(`${OUT}/full-${i + 1}.jpg`, Buffer.from(full.b, "base64"));  // the bought photo, no watermark
  const sh = await D.evaluate(async ({ c, id }) => (await (await fetch("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: c, id, hidePlate: true }) })).json()), { c: code, id: ph.id });
  res["share" + (i + 1)] = { hidePlate: sh.hidePlate, token: !!sh.token, error: sh.error };
  if (sh.token) {
    const img = await D.evaluate(async (t) => { const r = await fetch(`/api/shared?t=${t}`); const b = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { st: r.status, b: btoa(s) }; }, sh.token);
    if (img.st === 200) writeFileSync(`${OUT}/shared-${i + 1}.jpg`, Buffer.from(img.b, "base64"));
    res["share" + (i + 1)].status = img.st;
  }
}
console.log(JSON.stringify(res)); writeFileSync(`${OUT}/toy-live.json`, JSON.stringify(res, null, 1));
await b.close();
