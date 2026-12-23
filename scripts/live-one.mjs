// One upload through the live job with a chosen photo and plate (team test accounts, ?t=internal).
// Usage: IMG=ai-check/c02.jpg PLATE="DUBAI A 47213" node scripts/live-one.mjs out
// Prints the code, the upload time and what the driver sees (shown / held) once the job has handled the photo.
import { chromium, webkit, devices } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "out";
const IMG = decodeURIComponent(new URL("../docs/demo-assets/" + (process.env.IMG || "ai-check/c02.jpg"), import.meta.url).pathname);
const PLATE = process.env.PLATE || "DUBAI A 47213", COLOUR = process.env.COLOUR || "White", MODEL = process.env.MODEL || "Land Cruiser";
mkdirSync(OUT, { recursive: true });
const b = await (process.env.ENGINE === "chromium" ? chromium : webkit).launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const mkctx = async () => { const c = await b.newContext({ ...devices["iPhone 15"] }); await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} }); return c; };
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name); await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(p, "Continue").click();
}
const r = { img: process.env.IMG || "ai-check/c02.jpg", plate: PLATE };
const P = await (await mkctx()).newPage();
await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com");
await btn(P, "Get a photographer code").click(); await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor();
const D = await (await mkctx()).newPage();
await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com");
await typePlate(D, PLATE); await D.locator("input[type=checkbox]:visible").last().check();
await btn(D, "Get my code").click(); await D.locator("#colour").waitFor();
r.code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0];
await D.fill("#colour", COLOUR); await D.fill("#model", MODEL);
await btn(D, "Request a photographer").click(); await D.getByText("Waiting for a photographer").filter({ visible: true }).waitFor();
await P.goto(BASE + "/photographer", { waitUntil: "networkidle" }); await P.getByText(r.code).filter({ visible: true }).first().waitFor({ timeout: 30000 });
await P.locator("div:visible, li:visible").filter({ hasText: r.code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first().click();
await P.locator("div:visible, li:visible").filter({ hasText: r.code }).filter({ hasText: "Upload photos" }).last().locator("a, button").filter({ hasText: "Upload photos" }).first().click();
if (!(await P.evaluate((c) => document.body.innerText.includes("The driver of " + c), r.code))) throw new Error("upload screen is not for " + r.code);
await P.locator("main:visible input[type=file]").setInputFiles([{ name: "shot-1.jpg", mimeType: "image/jpeg", buffer: readFileSync(IMG) }]);
await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
const t0 = Date.now(); await P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first().click();
await P.waitForFunction(() => /\d+ photos? sent to/.test(document.body.innerText), null, { timeout: 300000 });
r.uploadS = +((Date.now() - t0) / 1000).toFixed(1); r.sentAt = new Date().toISOString(); const t1 = Date.now();
let g = {};
for (let i = 0; i < 200; i++) {
  g = await D.evaluate(async (c) => (await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json()), r.code);
  if ((g.photos?.length || 0) + (g.held || 0) >= 1 && !g.waiting) break;
  await sleep(3000);
}
r.handledS = +((Date.now() - t1) / 1000).toFixed(1); r.shown = g.photos?.length || 0; r.held = g.held || 0;
await D.goto(BASE + "/driver/request", { waitUntil: "networkidle" }).catch(() => {}); await sleep(1500);
r.driverSees = (await D.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 400);
await D.screenshot({ path: OUT + "/driver.png" });
console.log(JSON.stringify(r)); writeFileSync(OUT + "/live-one.json", JSON.stringify(r, null, 1));
await b.close();
