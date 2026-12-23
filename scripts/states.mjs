// Hard states on the live site: two photographers accept the same driver at once, a cancelled payment, the Back button,
// and an accessibility sweep of each screen (every control has a name VoiceOver can read; tap areas at least 44 x 44).
// Team test accounts, ?t=internal. Usage: node scripts/states.mjs out
import { chromium, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "out";
const IMG = decodeURIComponent(new URL("../docs/demo-assets/", import.meta.url).pathname);
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const page = async () => { const c = await b.newContext({ ...devices["iPhone 15"] }); await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} }); return c.newPage(); };
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name); await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(p, "Continue").click();
}
async function photographer(name) {
  const P = await page(); await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com");
  await btn(P, "Get a photographer code").click(); await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
  await P.fill("#duty-name", name); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor(); return P;
}
const out = {};
const audit = async (p, name) => {
  const r = await p.evaluate(() => {
    const els = [...document.querySelectorAll("button, a[href], input, select, textarea, [role=button], [role=switch], [role=tab]")].filter((e) => e.offsetParent !== null);
    const nameOf = (e) => (e.getAttribute("aria-label") || e.getAttribute("title") || e.textContent || e.value || (e.labels && [...e.labels].map((l) => l.textContent).join(" ")) || e.getAttribute("placeholder") || (e.querySelector("img[alt]")?.alt) || "").trim();
    const noName = els.filter((e) => !nameOf(e)).map((e) => e.outerHTML.slice(0, 90));
    const small = els.filter((e) => { const b = e.getBoundingClientRect(); return (b.width < 44 || b.height < 44) && e.type !== "hidden" && !["checkbox", "radio"].includes(e.type); })
      .map((e) => { const b = e.getBoundingClientRect(); return `${Math.round(b.width)}x${Math.round(b.height)} ${(e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 30)}`; });
    const imgs = [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length;
    return { controls: els.length, noName, small, imagesWithoutAlt: imgs };
  });
  out["a11y " + name] = r; await p.screenshot({ path: `${OUT}/${name}.png` });
};
try {
  const P1 = await photographer("Saeed"), P2 = await photographer("Hamad");
  await audit(P1, "photographer-duty");
  const D = await page(); await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com");
  await audit(D, "driver-plate");
  await typePlate(D, "DUBAI G 47213"); await D.locator("input[type=checkbox]:visible").last().check();
  await btn(D, "Get my code").click(); await D.locator("#colour").waitFor();
  const code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0]; out.code = code;
  await D.fill("#colour", "White"); await D.fill("#model", "Land Cruiser"); await audit(D, "driver-code");
  await btn(D, "Request a photographer").click(); await D.getByText("Waiting for a photographer").filter({ visible: true }).waitFor(); await audit(D, "driver-waiting");
  for (const P of [P1, P2]) await P.getByText(code).filter({ visible: true }).first().waitFor({ timeout: 30000 });
  const acc = (P) => P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first();
  await Promise.all([acc(P1).click(), acc(P2).click()]); await sleep(4000);
  const t1 = await P1.evaluate(() => document.body.innerText), t2 = await P2.evaluate(() => document.body.innerText);
  out.doubleAccept = { p1HasPlate: t1.includes("DUBAI G 47213"), p2HasPlate: t2.includes("DUBAI G 47213"),
    p1Told: /accepted .* first/.test(t1), p2Told: /accepted .* first/.test(t2) };
  out.doubleAccept.ok = out.doubleAccept.p1HasPlate !== out.doubleAccept.p2HasPlate;
  await P1.screenshot({ path: `${OUT}/double-accept-1.png` }); await P2.screenshot({ path: `${OUT}/double-accept-2.png` });
  const P = out.doubleAccept.p1HasPlate ? P1 : P2;
  await btn(P, "Upload photos").click(); await P.locator("main:visible input[type=file]").setInputFiles([IMG + "two-cars-madeup.jpg"]);
  await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
  await audit(P, "photographer-upload");
  await P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first().click();
  await P.waitForFunction(() => /\d+ photos? sent to/.test(document.body.innerText), null, { timeout: 180000 });
  await D.locator("a").filter({ hasText: "See your photos" }).waitFor({ timeout: 600000 }); await audit(D, "driver-ready");
  await btn(D, "See your photos").click(); await D.locator('img[alt="Your car on the dune"]:visible').first().waitFor();
  try { await D.getByText("How were your photos?").filter({ visible: true }).waitFor({ timeout: 9000 }); await audit(D, "feedback-sheet"); await btn(D, "Not now").click(); } catch {}
  await audit(D, "gallery");
  await btn(D, "Buy this photo").click(); await D.getByText("Test payment, no money moves.", { exact: true }).filter({ visible: true }).first().waitFor(); await sleep(3000);
  const sc = D.getByText("Pay with a test card instead").filter({ visible: true }); if (await sc.count()) { await sc.click(); await sleep(4000); }
  out.payForm = await D.evaluate(() => [...document.querySelectorAll(".ios-sheet iframe")].map((f) => {
    const chain = []; let e = f; for (let i = 0; i < 6 && e; i++, e = e.parentElement) { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e);
      chain.push(`${e.tagName.toLowerCase()}.${(e.className || "").toString().slice(0, 24)} w=${Math.round(b.width)} ${cs.display}`); }
    return { title: f.title.slice(0, 40), chain }; }));
  await audit(D, "pay-sheet");
  await btn(D, "Cancel").click(); await sleep(1500);
  const g = await D.evaluate(async (c) => (await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json()), code);
  out.cancelledPayment = { sheetClosed: !(await D.getByText("Test payment, no money moves.", { exact: true }).filter({ visible: true }).first().isVisible().catch(() => false)), buyStillThere: await btn(D, "Buy this photo").isVisible(), sold: g.photos.some((p) => p.sold) };
  out.cancelledPayment.ok = out.cancelledPayment.sheetClosed && out.cancelledPayment.buyStillThere && !out.cancelledPayment.sold;
  const before = D.url(); await D.goBack(); await sleep(1500); out.back = { from: before.replace(BASE, ""), to: D.url().replace(BASE, "") };
  await btn(D, "Back").click().catch(() => {}); await sleep(1200); out.backButton = D.url().replace(BASE, "");
  for (const path of ["/", "/album", "/book", "/privacy", "/problem", "/qr", "/driver"]) { await D.goto(BASE + path, { waitUntil: "networkidle" }); await audit(D, "page" + path.replace(/\//g, "-")); }
} catch (e) { out.error = e.message.split("\n")[0]; }
console.log(JSON.stringify(out, null, 1)); writeFileSync(`${OUT}/states.json`, JSON.stringify(out, null, 1));
await b.close();
