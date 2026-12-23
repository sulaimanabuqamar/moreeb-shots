// Measures the payment sheet: the width of the Stripe card form and of each box around it. Usage: node scripts/paysheet-debug.mjs out MS-XXXX [dark]
import { chromium, webkit, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev";
const [OUT = "out", CODE, dark] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const b = await (process.env.ENGINE === "webkit" ? webkit : chromium).launch();
const c = await b.newContext({ ...devices["iPhone 15"], colorScheme: dark ? "dark" : "light" });
await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); localStorage.setItem("ms_fb_done", "1"); } catch {} });
const p = await c.newPage();
await p.goto(`${BASE}/c/${CODE}?t=internal`, { waitUntil: "networkidle" });
try { await p.getByText("How were your photos?").filter({ visible: true }).waitFor({ timeout: 8000 }); await p.locator("button:visible").filter({ hasText: "Not now" }).first().click(); } catch {}
await p.locator("button:visible, a:visible").filter({ hasText: "Buy this photo" }).first().click();
await p.waitForTimeout(6000);
const sc = p.getByText("Pay with a test card instead").filter({ visible: true }); if (await sc.count()) await sc.click();
await p.waitForTimeout(4000);
const r = await p.evaluate(() => [...document.querySelectorAll(".ios-sheet iframe")].map((f) => {
  const chain = []; let e = f; for (let i = 0; i < 7 && e; i++, e = e.parentElement) { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    chain.push(`${e.tagName.toLowerCase()}.${(e.className || "").toString().slice(0, 30)} w=${Math.round(b.width)} disp=${cs.display} pos=${cs.position}`); }
  return { title: f.title, chain };
}));
await p.screenshot({ path: `${OUT}/paysheet-${dark ? "dark" : "light"}.png` });
console.log(JSON.stringify(r, null, 1)); writeFileSync(`${OUT}/paysheet.json`, JSON.stringify(r, null, 1));
await b.close();
