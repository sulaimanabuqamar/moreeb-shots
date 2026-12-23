// A request nobody accepts: what the driver sees after 5 minutes (team test accounts, ?t=internal).
// Afterwards a test photographer accepts it so it does not sit in real photographers' lists. Usage: node scripts/nobody-accepts.mjs out
import { chromium, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "out";
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const mkctx = async () => { const c = await b.newContext({ ...devices["iPhone 15"] }); await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} }); return c; };
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name); await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(p, "Continue").click();
}
const r = {};
const D = await (await mkctx()).newPage();
await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com");
await typePlate(D, "DUBAI G 47213"); await D.locator("input[type=checkbox]:visible").last().check();
await btn(D, "Get my code").click(); await D.locator("#colour").waitFor();
r.code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0];
await D.fill("#colour", "White"); await D.fill("#model", "Land Cruiser");
await btn(D, "Request a photographer").click(); await D.getByText("Waiting for a photographer").filter({ visible: true }).waitFor();
r.at0 = (await D.evaluate(() => document.body.innerText)).slice(0, 400);
await D.screenshot({ path: OUT + "/na-0min.png" });
await D.waitForTimeout(5 * 60 * 1000 + 30000);
r.at5 = (await D.evaluate(() => document.body.innerText)).slice(0, 600);
r.noteShown = r.at5.includes("No photographer has accepted yet");
await D.screenshot({ path: OUT + "/na-5min.png", fullPage: true });
await D.reload({ waitUntil: "networkidle" }); r.afterReload = (await D.evaluate(() => document.body.innerText)).includes("No photographer has accepted yet");
// clear it: a test photographer accepts it, and the driver's page is checked again
const P = await (await mkctx()).newPage();
await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com");
await btn(P, "Get a photographer code").click(); await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor();
await P.getByText(r.code).filter({ visible: true }).first().waitFor({ timeout: 30000 });
await P.locator("div:visible, li:visible").filter({ hasText: r.code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first().click();
await P.getByText("DUBAI G 47213").filter({ visible: true }).first().waitFor();
await D.getByText("will photograph your climb").filter({ visible: true }).first().waitFor({ timeout: 30000 }); r.acceptedLater = true;
// leftovers from an earlier failed try (CLEAR="MS-AAAA MS-BBBB"): accept them too, so they leave the open list
for (const c of (process.env.CLEAR || "").split(/\s+/).filter(Boolean)) {
  await P.goto(BASE + "/photographer", { waitUntil: "networkidle" });
  const row = P.locator("div:visible, li:visible").filter({ hasText: c }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first();
  if (await row.count()) { await row.click(); await P.waitForTimeout(1500); r["cleared_" + c] = true; }
}
await D.screenshot({ path: OUT + "/na-accepted.png" });
console.log(JSON.stringify({ test: "nobody accepts", ...r, ok: r.noteShown && r.afterReload && r.acceptedLater }));
writeFileSync(OUT + "/nobody-accepts.json", JSON.stringify(r, null, 1));
await b.close();
