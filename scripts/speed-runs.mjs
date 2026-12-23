// Upload-to-ready timing on the live site: runs of 1 photo and of 4 photos (team test accounts, ?t=internal).
// For each run: seconds to upload on the phone, and seconds from the upload finishing to "photos ready" on the driver's page.
// The erase job's own log gives each step inside the job. Usage: node scripts/speed-runs.mjs out [runsEach=5] [sizes=1,4]
import { chromium, devices } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "out", RUNS = +(process.argv[3] || 5);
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
const P = await (await mkctx()).newPage();
await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com");
await btn(P, "Get a photographer code").click(); await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor();
const two = readFileSync(IMG + "two-cars-madeup.jpg"), one = readFileSync(IMG + "suv-madeup.jpg");
const rows = [];
const SIZES = (process.argv[4] || "1,4").split(",").map(Number);  // e.g. "4" for 4-photo runs only
for (const n of SIZES.flatMap((k) => Array(RUNS).fill(k))) {  // each run is a new driver; its own card's Upload button is used
  const r = { photos: n };
  try {
    const c = await mkctx(); const D = await c.newPage();
    await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com");
    await typePlate(D, "DUBAI G 47213"); await D.locator("input[type=checkbox]:visible").last().check();
    await btn(D, "Get my code").click(); await D.locator("#colour").waitFor();
    r.code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0];
    await D.fill("#colour", "White"); await D.fill("#model", "Land Cruiser");
    await btn(D, "Request a photographer").click(); await D.getByText("Waiting for a photographer").filter({ visible: true }).waitFor();
    await P.goto(BASE + "/photographer", { waitUntil: "networkidle" }); await P.getByText(r.code).filter({ visible: true }).first().waitFor({ timeout: 30000 });
    await P.locator("div:visible, li:visible").filter({ hasText: r.code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first().click();
    await P.getByText("DUBAI G 47213").filter({ visible: true }).first().waitFor();
    await P.locator("div:visible, li:visible").filter({ hasText: r.code }).filter({ hasText: "Upload photos" }).last().locator("a, button").filter({ hasText: "Upload photos" }).first().click();
    if (!(await P.evaluate((c) => document.body.innerText.includes("The driver of " + c), r.code))) throw new Error("upload screen is not for " + r.code);
    // IMGS="drone-size/neo1.jpg,..." (files under docs/demo-assets) uploads those photos instead of the two default ones
    const own = (process.env.IMGS || "").split(",").filter(Boolean).map((f) => readFileSync(IMG + f));
    const files = Array.from({ length: n }, (_, i) => ({ name: `shot-${i + 1}.jpg`, mimeType: "image/jpeg", buffer: own.length ? own[i % own.length] : i % 2 ? one : two }));
    await P.locator("main:visible input[type=file]").setInputFiles(files);
    await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
    const t0 = Date.now(); await P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first().click();
    await P.waitForFunction(() => /\d+ photos? sent to/.test(document.body.innerText), null, { timeout: 300000 });
    r.uploadS = +((Date.now() - t0) / 1000).toFixed(1); r.sentAt = new Date().toISOString(); const t1 = Date.now();
    await D.locator("a").filter({ hasText: "See your photos" }).waitFor({ timeout: 15 * 60 * 1000 });
    r.readyS = +((Date.now() - t1) / 1000).toFixed(1);
    const g = await D.evaluate(async (c) => (await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json()), r.code);
    r.shown = g.photos?.length; r.held = g.held;
    await btn(P, "Mark as done").click().catch(() => {});
    await c.close();
  } catch (e) { r.error = e.message.split("\n")[0]; }
  rows.push(r); console.log(JSON.stringify(r));
}
writeFileSync(`${OUT}/speed-runs.json`, JSON.stringify(rows, null, 1));
await b.close();
