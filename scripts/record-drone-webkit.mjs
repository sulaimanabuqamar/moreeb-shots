// This films the app as it was before 25 December 2026 (tag before-simple-app); the screens it taps are gone. Run it from that tag.
// Records the drone scene of the slide 4 video on the live site: one upload of 4 of our own photos taken from
// up the dune, filmed in WebKit at iPhone 15 size like record-demo-webkit.mjs. Four test drivers, one for each photo's made-up plate,
// get a code first, off camera. Then waits and logs how many photos reached each driver.
// Usage (Mac): node scripts/record-drone-webkit.mjs <outdir>
import { webkit, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "/tmp/ms_drone";
const REPO = decodeURIComponent(new URL("..", import.meta.url).pathname), IMG = REPO + "docs/demo-assets/tal-moreeb/";
const FILES = [1, 2, 3, 4].map((n) => `${IMG}from-above-${n}.jpg`);
mkdirSync(`${OUT}/drone`, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const tap = async (l) => { await l.scrollIntoViewIfNeeded(); await sleep(500); await l.click(); };
const b = await webkit.launch();
const page = async () => { const c = await b.newContext({ ...devices["iPhone 15"], locale: "en-US", colorScheme: "light" }); await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); localStorage.setItem("ms_fb", "1"); } catch {} }); return c.newPage(); };
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name); await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(p, "Continue").click();
}
const marks = []; const mark = (beat) => { marks.push({ who: "N", beat, epoch: Date.now() / 1000 }); console.log(beat); };
const drivers = [];
for (const plate of ["DUBAI H 30586", "DUBAI K 71942", "DUBAI L 58204", "DUBAI M 63178"]) {
  const D = await page(); await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com");
  await typePlate(D, plate); await D.locator("input[type=checkbox]:visible").last().check();
  await btn(D, "Get my code").click(); await D.locator("#colour").waitFor();
  const code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0]; drivers.push({ D, plate, code }); console.log(plate, code);
}
const P = await page();
await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com");
await btn(P, "Get a photographer code").click(); await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor();
const list = []; let n = 0, on = true;
const loop = (async () => { while (on) { const t = Date.now() / 1000; try { const buf = await P.screenshot({ type: "jpeg", quality: 88, scale: "device", timeout: 5000 }); const file = `${String(n++).padStart(5, "0")}.jpg`; writeFileSync(`${OUT}/drone/${file}`, buf); list.push({ file, t }); } catch { await sleep(50); } } })();
let failed = null;
try {
  mark("duty page"); await sleep(800); await tap(btn(P, "Upload drone shots")); await sleep(1500); mark("drone screen");
  await P.locator("main:visible input[type=file]").setInputFiles(FILES);
  await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload 4 photos/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
  await P.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth)); mark("drone ready");
  await sleep(3000); mark("drone tap upload"); await tap(P.locator("button").filter({ hasText: /^Upload 4 photos/ }).first());
  await P.getByText(/4 photos uploaded/).filter({ visible: true }).first().waitFor({ timeout: 180000 }); mark("drone sent"); await sleep(6000);
} catch (e) { failed = e.message.split("\n")[0]; console.log("FAIL", failed); }
on = false; await loop; writeFileSync(`${OUT}/drone/frames.json`, JSON.stringify(list));
const t1 = Date.now(), got = {};
while (!failed && Date.now() - t1 < 4 * 60 * 1000) {
  for (const d of drivers) { const g = await d.D.evaluate(async (c) => (await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json()), d.code); if ((g.photos || []).length !== got[d.code]) { got[d.code] = (g.photos || []).length; console.log(((Date.now() - t1) / 1000).toFixed(0), "s after upload:", d.plate, d.code, "has", got[d.code]); } }
  if (Object.values(got).reduce((a, x) => a + x, 0) >= 4) break; await sleep(3000);
}
writeFileSync(`${OUT}/marks.json`, JSON.stringify({ failed, marks, got }, null, 1)); await b.close(); console.log("done");
