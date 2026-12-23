// Upload safety on the live site: slow 3G, the connection dropping halfway, the app closed during an upload, and the
// same photo sent twice. For each, counts what reaches the driver's gallery: nothing may be lost or doubled.
// Team test accounts, ?t=internal, made-up plate. Usage: node scripts/upload-robustness.mjs out
import { chromium, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "out";
const IMG = decodeURIComponent(new URL("../docs/demo-assets/", import.meta.url).pathname);
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const mkctx = async () => { const c = await b.newContext({ ...devices["iPhone 15"] }); await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} }); return c; };
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name); await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(p, "Continue").click();
}
const cP = await mkctx(); let P = await cP.newPage();
await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com");
await btn(P, "Get a photographer code").click(); await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor();
const pid = await P.evaluate(() => localStorage.getItem("ms_pid") || (document.body.innerText.match(/P-[A-Z0-9]{6}/) || [])[0]);
async function newDriver() {
  const c = await mkctx(); const D = await c.newPage();
  await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com");
  await typePlate(D, "DUBAI G 47213"); await D.locator("input[type=checkbox]:visible").last().check();
  await btn(D, "Get my code").click(); await D.locator("#colour").waitFor();
  const code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0];
  await D.fill("#colour", "White"); await D.fill("#model", "Land Cruiser");
  await btn(D, "Request a photographer").click(); await D.getByText("Waiting for a photographer").filter({ visible: true }).waitFor();
  await P.goto(BASE + "/photographer", { waitUntil: "networkidle" });
  await P.getByText(code).filter({ visible: true }).first().waitFor({ timeout: 30000 });
  await P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first().click();
  await P.getByText("DUBAI G 47213").filter({ visible: true }).first().waitFor();
  // the Upload button in this driver's own card (earlier drivers may still be listed)
  await P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ hasText: "Upload photos" }).last().locator("a, button").filter({ hasText: "Upload photos" }).first().click();
  await P.getByText(code).filter({ visible: true }).first().waitFor();
  const onPage = await P.evaluate((c) => document.body.innerText.includes("The driver of " + c), code);
  if (!onPage) throw new Error("upload screen is not for " + code);
  return { c, D, code };
}
const gallery = (code) => P.evaluate(async (c) => { const g = await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json();
  return { shown: g.photos?.length ?? 0, waiting: g.waiting ?? null, held: g.held ?? 0 }; }, code);
async function pick(files) {
  await P.locator("main:visible input[type=file]").setInputFiles(files.map((f) => IMG + f));
  await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
}
const tapUpload = () => P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first().click();
const sent = (ms = 240000) => P.waitForFunction(() => /\d+ photos? sent to/.test(document.body.innerText), null, { timeout: ms });
async function settle(code, expect) {  // wait until the job has handled every photo, then count
  const t0 = Date.now(); let g;
  do { await sleep(5000); g = await gallery(code); } while (Date.now() - t0 < 240000 && (g.waiting || g.shown + g.held < expect));
  return g;
}
const rows = [];
// ONLY="app closed" runs just the tests whose name contains it; CLOSE_AT="600 1200 2400" closes the app at each of those ms.
const ONLY = process.env.ONLY || "";
async function test(name, fn) {
  if (ONLY && !name.includes(ONLY)) return;
  const t0 = Date.now(); let r;
  try { r = await fn(); } catch (e) { r = { error: e.message.split("\n")[0] }; }
  r = { test: name, secs: +((Date.now() - t0) / 1000).toFixed(1), ...r }; rows.push(r); console.log(JSON.stringify(r));
  await P.screenshot({ path: `${OUT}/${name.replace(/\W+/g, "-")}.png` }).catch(() => {});
}
await test("slow 3G, 2 photos", async () => {
  const { code } = await newDriver();
  const s = await cP.newCDPSession(P);
  await s.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 400 * 1024 / 8, uploadThroughput: 400 * 1024 / 8 });
  await pick(["suv-madeup.jpg", "two-cars-madeup.jpg"]); const t = Date.now(); await tapUpload(); await sent(300000);
  const up = (Date.now() - t) / 1000;
  await s.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const g = await settle(code, 2); return { code, uploadSeconds: +up.toFixed(1), ...g, expected: 2, ok: g.shown + g.held === 2 };
});
await test("connection drops halfway", async () => {
  const { code } = await newDriver();
  await pick(["suv-madeup.jpg", "two-cars-madeup.jpg"]); await tapUpload(); await sleep(900);
  await cP.setOffline(true); await sleep(8000); await P.screenshot({ path: `${OUT}/drop-offline.png` }); await cP.setOffline(false);
  const ui = await P.evaluate(() => document.body.innerText.slice(0, 600));
  // the app's own way to finish: a retry button if it shows one, else send again what is left
  const retry = P.locator("button").filter({ hasText: /Try again|Retry|Upload \d+ photos?/ }).first();
  let retried = false;
  if (await retry.count()) { await retry.click(); retried = true; }
  await sent(240000).catch(() => {});
  const g = await settle(code, 2); return { code, retried, ...g, expected: 2, ok: g.shown + g.held === 2, screenAfterDrop: ui.replace(/\s+/g, " ").slice(0, 200) };
});
for (const closeAt of (process.env.CLOSE_AT || "1200").split(/\s+/).map(Number)) await test(`app closed during upload${closeAt === 1200 ? "" : ` at ${closeAt} ms`}`, async () => {
  const { code } = await newDriver();
  await pick(["suv-madeup.jpg", "two-cars-madeup.jpg"]); await tapUpload(); await sleep(closeAt);
  await P.close(); P = await cP.newPage(); await P.goto(BASE + "/photographer", { waitUntil: "networkidle" });
  await sleep(3000); const after = await P.evaluate(() => document.body.innerText.slice(0, 500));
  const offered = after.includes("Didn't finish uploading");
  if (offered) {  // the app's own way back: send what didn't go
    await btn(P, "Upload them now").click();
    await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
    await tapUpload(); await sent();
  }
  const g1 = await settle(code, 2);
  return { code, offered, ...g1, expected: 2, ok: g1.shown + g1.held === 2, reopened: after.replace(/\s+/g, " ").slice(0, 200) };
});
await test("two codes cut off", async () => {  // the app closed mid-upload for two drivers in a row: each code is offered and finished in turn
  const a = await newDriver();
  await pick(["suv-madeup.jpg", "two-cars-madeup.jpg"]); await tapUpload(); await sleep(400);
  await P.close(); P = await cP.newPage(); await P.goto(BASE + "/photographer", { waitUntil: "networkidle" });
  const b = await newDriver();
  await pick(["suv-madeup.jpg", "two-cars-madeup.jpg"]); await tapUpload(); await sleep(400);
  await P.close(); P = await cP.newPage(); await P.goto(BASE + "/photographer", { waitUntil: "networkidle" }); await sleep(3000);
  const offers = [];
  for (let k = 0; k < 3; k++) {
    const txt = await P.evaluate(() => document.body.innerText);
    if (!txt.includes("Didn't finish uploading")) break;
    offers.push((txt.match(/\d+ photos? for MS-[A-Z0-9]{4} stopped/) || [""])[0]);
    await btn(P, "Upload them now").click();
    await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
    await tapUpload(); await sent();
    await P.goto(BASE + "/photographer", { waitUntil: "networkidle" }); await sleep(2000);
  }
  const ga = await settle(a.code, 2), gb = await settle(b.code, 2);
  return { codes: [a.code, b.code], offers, a: ga.shown + ga.held, b: gb.shown + gb.held, expected: 2, ok: ga.shown + ga.held === 2 && gb.shown + gb.held === 2 };
});
await test("same photo sent twice", async () => {
  const { code } = await newDriver();
  await pick(["suv-madeup.jpg", "suv-madeup.jpg"]); const n1 = await P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first().innerText();
  await tapUpload(); await sent();
  await btn(P, "Add more photos").click().catch(() => {});
  await pick(["suv-madeup.jpg"]).catch(() => {}); const n2 = await P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first().innerText().catch(() => "none");
  if (n2 !== "none") { await tapUpload(); await sent().catch(() => {}); }
  const g = await settle(code, 1); return { code, firstButton: n1, secondButton: n2, ...g, expected: 1, ok: g.shown + g.held === 1 };
});
writeFileSync(`${OUT}/upload-robustness.json`, JSON.stringify(rows, null, 1));
await b.close();
