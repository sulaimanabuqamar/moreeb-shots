// Records the redesigned app on the live site for the slide 4 video: two phones (driver, photographer), real runs,
// ?t=internal, team test accounts (example.com), made-up plate, Stripe test card. Logs every beat's time in each video.
// Usage: node scripts/record-demo.mjs <outdir>   (runs on GitHub Actions: .github/workflows/browser-run.yml)
import { chromium, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "/tmp/ms_rec";
const REPO = process.env.REPO_DIR || decodeURIComponent(new URL("..", import.meta.url).pathname);
const IMG = REPO + "docs/demo-assets/";
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
const ctxOpts = () => ({ ...devices["iPhone 15"], viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const cD = await b.newContext(ctxOpts()), cP = await b.newContext(ctxOpts());
for (const c of [cD, cP]) await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} });
const D = await cD.newPage(), P = await cP.newPage();
// Film each phone at full sharpness (2x): Chrome's own screen stream, one JPEG per change, with its time.
async function film(page, name) {
  mkdirSync(`${OUT}/${name}`, { recursive: true });
  const s = await page.context().newCDPSession(page); const list = []; let n = 0;
  s.on("Page.screencastFrame", (f) => {
    const file = `${String(n++).padStart(5, "0")}.jpg`; writeFileSync(`${OUT}/${name}/${file}`, Buffer.from(f.data, "base64"));
    list.push({ file, t: f.metadata.timestamp }); s.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await s.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 786, maxHeight: 1704 });
  return async () => { await s.send("Page.stopScreencast").catch(() => {}); writeFileSync(`${OUT}/${name}/frames.json`, JSON.stringify(list)); };
}
const stopD = await film(D, "driver"), stopP = await film(P, "photographer");
const tD = Date.now(), tP = tD;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const marks = [];
const mark = (who, beat) => { const t = ((Date.now() - tD) / 1000).toFixed(2); marks.push({ who, beat, t: +t, epoch: Date.now() / 1000 }); console.log(who, t, beat); };
async function noFeedback(p) {  // the "How were your photos?" sheet: answer "Not now" so it doesn't cover the next step
  const s = p.getByText("How were your photos?").filter({ visible: true }); try { await s.waitFor({ timeout: 9000 }); await sleep(900); await btn(p, "Not now").click(); await sleep(700); } catch {}
}
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const tap = async (p, l) => { await l.scrollIntoViewIfNeeded(); await sleep(500); await l.click(); };
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name); await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check();
}
let code = "";
try {
  await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com");
  await btn(P, "Continue").click(); await btn(P, "Get a photographer code").click();
  await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
  await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor();
  mark("P", "on duty");

  await D.goto(BASE + "/?t=internal", { waitUntil: "networkidle" }); mark("D", "home"); await sleep(1500);
  await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com");
  await btn(D, "Continue").click();
  await typePlate(D, "DUBAI G 47213");
  await D.locator("label.panel input[type=checkbox], input[type=checkbox]").last().check();
  await btn(D, "Get my code").click(); await D.locator("#colour").waitFor();
  code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0]; mark("D", "code " + code);
  await sleep(1200);
  await D.locator("#colour").pressSequentially("White", { delay: 90 }); await D.locator("#model").pressSequentially("Land Cruiser", { delay: 90 });
  await sleep(600); mark("D", "tap request");
  await tap(D, btn(D, "Request a photographer")); await D.getByText("Waiting for a photographer").filter({ visible: true }).waitFor(); mark("D", "waiting");

  await P.getByText("White Land Cruiser").filter({ visible: true }).waitFor({ timeout: 30000 }); mark("P", "request in");
  await sleep(1500); mark("P", "tap accept");
  await tap(P, P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first());
  await P.getByText("DUBAI G 47213").filter({ visible: true }).first().waitFor(); mark("P", "accepted, plate shown");
  await D.getByText("accepted").filter({ visible: true }).first().waitFor({ timeout: 20000 }); mark("D", "accepted");
  await sleep(2000);
  await tap(P, btn(P, "Start shooting")); await sleep(1500);
  await tap(P, btn(P, "Upload photos"));
  await P.locator("main:visible input[type=file]").setInputFiles([IMG + "two-cars-madeup.jpg"]);
  await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
  mark("P", "photos picked"); await sleep(1500);
  mark("P", "tap upload");
  await tap(P, P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first());
  await P.waitForFunction(() => /\d+ photos? sent to/.test(document.body.innerText), null, { timeout: 180000 });
  mark("P", "sent"); const up = Date.now();
  await sleep(1500);
  if (await P.locator("#fb-wrong").count() || await P.getByText("How were").filter({ visible: true }).count()) await btn(P, "Not now").click().catch(() => {});
  await btn(P, "Mark as done").click().catch(() => {});
  await D.getByText("Removing other cars").filter({ visible: true }).first().waitFor({ timeout: 60000 }).catch(() => {});
  mark("D", "removing other cars");
  await D.locator("a").filter({ hasText: "See your photos" }).waitFor({ timeout: 15 * 60 * 1000 });
  mark("D", "ready " + Math.round((Date.now() - up) / 1000) + " s after upload");
  await sleep(1500);
  await tap(D, D.locator("a").filter({ hasText: "See your photos" }));
  await D.locator('img[alt="Your car on the dune"]:visible').first().waitFor(); await sleep(800); mark("D", "gallery");
  await noFeedback(D);
  await sleep(800); mark("D", "tap buy");
  await tap(D, btn(D, "Buy this photo"));
  await D.getByText("Test payment, no money moves.", { exact: true }).filter({ visible: true }).waitFor(); mark("D", "pay sheet");
  await sleep(3500);
  const sc = D.getByText("Pay with a test card instead").filter({ visible: true }); if (await sc.count()) await sc.click();
  const f = D.frameLocator('iframe[title*="Secure payment input"]').first();
  await f.locator('input[name="number"]').waitFor({ timeout: 30000 });
  await f.locator('input[name="number"]').pressSequentially("4242424242424242", { delay: 40 }); await f.locator('input[name="expiry"]').pressSequentially("1230", { delay: 60 }); await f.locator('input[name="cvc"]').pressSequentially("123", { delay: 60 });
  if (await f.locator('input[name="postalCode"]').count()) await f.locator('input[name="postalCode"]').fill("12345");
  await sleep(600); mark("D", "tap pay");
  await tap(D, btn(D, "Pay AED"));
  await D.getByText("Download photo").filter({ visible: true }).first().waitFor({ timeout: 60000 }); await sleep(800); mark("D", "bought");
  const full = await D.evaluate(async (c) => {  // the bought photo, as the driver gets it, for the before-and-after
    const g = await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json();
    const id = g.photos.find((p) => p.sold)?.id || g.photos[0].id;
    const r = await fetch(`/api/photo?code=${c}&id=${id}&kind=full`); const b = new Uint8Array(await r.arrayBuffer());
    let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { status: r.status, b64: btoa(s) };
  }, code);
  if (full.status === 200) writeFileSync(`${OUT}/after.jpg`, Buffer.from(full.b64, "base64")); mark("D", "full photo " + full.status);
  await sleep(2500);
  await tap(D, D.locator("[role=switch]:visible").first()); await D.locator("[role=switch][aria-checked=true]:visible").first().waitFor({ timeout: 30000 });
  await D.goto(BASE + "/album", { waitUntil: "networkidle" }); await D.getByText("Climb on").filter({ visible: true }).first().waitFor();
  await D.waitForFunction(() => [...document.images].every((i) => i.complete)); mark("D", "album");
  await sleep(3000);
  await D.goto(BASE + "/book", { waitUntil: "networkidle" }); await D.locator("button[aria-pressed]:visible").first().waitFor(); mark("D", "book");
  await sleep(1200); await tap(D, D.locator("button[aria-pressed]:visible").first()); await sleep(700);
  await btn(D, "Sunset").click().catch(() => {}); await sleep(600);
  for (const [id, v] of [["#b-colour", "White"], ["#b-model", "Land Cruiser"]]) { const f = D.locator(id); if (await f.count() && !(await f.inputValue())) await f.pressSequentially(v, { delay: 70 }); }
  await sleep(800); mark("D", "tap book");
  await tap(D, btn(D, "Book ")); await D.getByText("Waiting for a photographer").filter({ visible: true }).first().waitFor({ timeout: 30000 }); mark("D", "booked");
  await sleep(2500);
  await P.goto(BASE + "/photographer", { waitUntil: "networkidle" }); await P.getByText("You are on duty").filter({ visible: true }).first().waitFor(); mark("P", "duty page");
  await sleep(1000);
  const drone = btn(P, "Upload drone shots"); if (await drone.count()) { await tap(P, drone); await sleep(1500); mark("P", "drone screen"); }
  await P.locator("main:visible input[type=file]").setInputFiles([IMG + "two-cars-madeup.jpg"]);
  await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
  await sleep(1200); mark("P", "drone tap upload"); await tap(P, P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first());
  await P.waitForFunction(() => /uploaded|sent/i.test(document.body.innerText), null, { timeout: 120000 }).catch(() => {}); mark("P", "drone sent");
  await sleep(2500);
  await sleep(2000);
} catch (e) { console.log("FAIL", e.message.split("\n")[0]); marks.push({ fail: e.message.split("\n")[0] }); }
await stopD(); await stopP(); await cD.close(); await cP.close(); await b.close();
writeFileSync(`${OUT}/marks.json`, JSON.stringify({ code, start: tD / 1000, marks }, null, 1));
console.log("done", code);
