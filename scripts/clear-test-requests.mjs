// Clears the team's own leftover test requests from photographers' open list: a test photographer accepts each listed code.
// Only codes given here are touched (team test runs, ?t=internal). Usage: CODES="MS-AAAA MS-BBBB" node scripts/clear-test-requests.mjs
import { chromium, devices } from "playwright";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev";
const codes = (process.env.CODES || "").split(/\s+/).filter(Boolean);
const b = await chromium.launch();
const c = await b.newContext({ ...devices["iPhone 15"] }); await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} });
const P = await c.newPage();
const btn = (t) => P.locator("button:visible, a:visible").filter({ hasText: t }).first();
await P.goto(BASE + "/photographer/new?t=internal", { waitUntil: "networkidle" });
await P.fill("#beta-name", "Demo Photographer"); await P.fill("#beta-email", "demo.photographer@example.com");
await P.locator("form[data-beta-private] input[type=checkbox]").check(); await btn("Continue").click();
await btn("Get a photographer code").click(); await btn("Start shooting").waitFor({ timeout: 60000 }); await btn("Start shooting").click();
await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor();
const out = {};
for (const code of codes) {
  await P.goto(BASE + "/photographer", { waitUntil: "networkidle" });
  const row = P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last();
  if (!(await row.count())) { out[code] = "not in the open list"; continue; }
  await row.locator("button").filter({ hasText: "Accept" }).first().click(); await P.waitForTimeout(2000);
  await P.goto(BASE + "/photographer", { waitUntil: "networkidle" });
  out[code] = (await P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).count()) ? "still open" : "cleared";
}
console.log(JSON.stringify(out));
await b.close();
