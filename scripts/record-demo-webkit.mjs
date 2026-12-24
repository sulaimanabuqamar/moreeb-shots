// This films the app as it was before 25 December 2026 (tag before-simple-app); the screens it taps are gone. Run it from that tag.
// Records the app on the live site for the slide 4 video, in WebKit (Safari's engine) at iPhone 15 size (393 x 852, 3x),
// on a Mac: two phones (driver, photographer), one real run, ?t=internal, team test accounts (example.com), made-up plate,
// Stripe test card. Each phone is filmed as a stream of full-resolution screenshots with their times; every beat is logged.
// Usage (Mac): node scripts/record-demo-webkit.mjs <outdir>
import { webkit, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "/tmp/ms_recw";
const REPO = process.env.REPO_DIR || decodeURIComponent(new URL("..", import.meta.url).pathname);
const IMG = REPO + "docs/demo-assets/";
mkdirSync(OUT, { recursive: true });
const b = await webkit.launch();
const ctxOpts = () => ({ ...devices["iPhone 15"], locale: "en-US", colorScheme: "light" });
const cD = await b.newContext(ctxOpts()), cP = await b.newContext(ctxOpts());
for (const c of [cD, cP]) await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} });
const D = await cD.newPage(), P = await cP.newPage();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Film a phone: screenshots one after another (as fast as WebKit gives them), each with the time it was taken.
function film(page, name) {
  mkdirSync(`${OUT}/${name}`, { recursive: true });
  const list = []; let n = 0, on = true;
  const loop = (async () => {
    while (on) {
      const t = Date.now() / 1000;
      try {
        const buf = await page.screenshot({ type: "jpeg", quality: 88, scale: "device", timeout: 5000 });
        const file = `${String(n++).padStart(5, "0")}.jpg`; writeFileSync(`${OUT}/${name}/${file}`, buf); list.push({ file, t });
      } catch { await sleep(50); }
    }
  })();
  return async () => { on = false; await loop; writeFileSync(`${OUT}/${name}/frames.json`, JSON.stringify(list)); };
}
const stopD = film(D, "driver"), stopP = film(P, "photographer");
const tD = Date.now();
const marks = [];
const mark = (who, beat) => { const t = ((Date.now() - tD) / 1000).toFixed(2); marks.push({ who, beat, t: +t, epoch: Date.now() / 1000 }); console.log(who, t, beat); };
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const tap = async (p, l) => { await l.scrollIntoViewIfNeeded(); await sleep(500); await l.click(); };
async function noFeedback(p) {  // the "How were your photos?" sheet: answer "Not now" so it doesn't cover the next step
  const s = p.getByText(/How were your photos|How was uploading/).filter({ visible: true }); try { await s.first().waitFor({ timeout: 9000 }); await sleep(900); await btn(p, "Not now").click(); await sleep(700); } catch {}
}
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
  await D.locator("input[type=checkbox]:visible").last().check();
  await btn(D, "Get my code").click(); await D.locator("#colour").waitFor();
  code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0]; mark("D", "code " + code);
  await sleep(1200);
  await D.locator("#colour").pressSequentially("White", { delay: 110 }); await D.locator("#model").pressSequentially("Nissan Patrol", { delay: 110 });
  await sleep(800); mark("D", "tap request");
  await tap(D, btn(D, "Request a photographer")); await D.getByText("Waiting for a photographer").filter({ visible: true }).waitFor(); mark("D", "waiting");

  await P.getByText("White Nissan Patrol").filter({ visible: true }).first().waitFor({ timeout: 30000 }); mark("P", "request in");
  await sleep(1800); mark("P", "tap accept");
  await tap(P, P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button").filter({ hasText: "Accept" }).first());
  await P.getByText("DUBAI G 47213").filter({ visible: true }).first().waitFor(); mark("P", "accepted, plate shown");
  await D.getByText("accepted").filter({ visible: true }).first().waitFor({ timeout: 20000 }); mark("D", "accepted");
  await sleep(2200);
  await tap(P, btn(P, "Start shooting")); await sleep(1500);
  await tap(P, P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ hasText: "Upload photos" }).last().locator("a, button").filter({ hasText: "Upload photos" }).first());
  await P.locator("main:visible input[type=file]").setInputFiles([IMG + "tal-moreeb/two-cars.jpg"]);
  await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
  mark("P", "photos picked"); await sleep(1800);
  mark("P", "tap upload");
  await tap(P, P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first());
  await P.waitForFunction(() => /\d+ photos? sent to/.test(document.body.innerText), null, { timeout: 180000 });
  mark("P", "sent"); const up = Date.now();
  await sleep(1500);
  await noFeedback(P);
  await btn(P, "Mark as done").click().catch(() => {});
  await D.getByText("Removing other cars").filter({ visible: true }).first().waitFor({ timeout: 60000 }).catch(() => {});
  mark("D", "removing other cars");
  await D.locator("a").filter({ hasText: "See your photos" }).waitFor({ timeout: 15 * 60 * 1000 });
  mark("D", "ready " + Math.round((Date.now() - up) / 1000) + " s after upload");
  await sleep(1800);
  await tap(D, D.locator("a").filter({ hasText: "See your photos" }));
  await D.locator('img[alt="Your car on the dune"]:visible').first().waitFor(); await sleep(800); mark("D", "gallery");
  await sleep(900); mark("D", "tap buy");
  await tap(D, btn(D, "Buy this photo"));
  await D.getByText("Test payment, no money moves.", { exact: true }).filter({ visible: true }).waitFor(); mark("D", "pay sheet");
  const f = D.frameLocator('iframe[title*="Secure payment input"]').first();
  await f.locator('input[name="number"]').waitFor({ timeout: 45000 }); mark("D", "card form shown");
  await sleep(2500);
  await f.locator('input[name="number"]').pressSequentially("4242424242424242", { delay: 70 }); await f.locator('input[name="expiry"]').pressSequentially("1230", { delay: 90 }); await f.locator('input[name="cvc"]').pressSequentially("123", { delay: 90 });
  if (await f.locator('input[name="postalCode"]').count()) await f.locator('input[name="postalCode"]').fill("12345");
  await sleep(900); mark("D", "tap pay");
  await tap(D, btn(D, "Pay AED"));
  await D.getByText("Download photo").filter({ visible: true }).first().waitFor({ timeout: 60000 }); await sleep(900); mark("D", "bought");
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
  await sleep(1200); await tap(D, D.locator("button[aria-pressed]:visible").first()); await sleep(800);
  await btn(D, "Sunset").click().catch(() => {}); await sleep(700);
  for (const [id, v] of [["#b-colour", "White"], ["#b-model", "Nissan Patrol"]]) { const x = D.locator(id); if (await x.count() && !(await x.inputValue())) await x.pressSequentially(v, { delay: 80 }); }
  await sleep(900); mark("D", "tap book");
  await tap(D, btn(D, "Book ")); await D.getByText("Waiting for a photographer").filter({ visible: true }).first().waitFor({ timeout: 30000 }); mark("D", "booked");
  await sleep(2500);
  await P.goto(BASE + "/photographer", { waitUntil: "networkidle" }); await P.getByText("You are on duty").filter({ visible: true }).first().waitFor(); mark("P", "duty page");
  await sleep(1000);
  const drone = btn(P, "Upload drone shots"); if (await drone.count()) { await tap(P, drone); await sleep(1500); mark("P", "drone screen"); }
  await P.locator("main:visible input[type=file]").setInputFiles([IMG + "tal-moreeb/two-cars.jpg"]);
  await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Upload \d+ photos?/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
  await sleep(1400); mark("P", "drone tap upload"); await tap(P, P.locator("button").filter({ hasText: /^Upload \d+ photos?/ }).first());
  await P.waitForFunction(() => /uploaded|sent/i.test(document.body.innerText), null, { timeout: 120000 }).catch(() => {}); mark("P", "drone sent");
  await sleep(4000);
} catch (e) { console.log("FAIL", e.message.split("\n")[0]); marks.push({ fail: e.message.split("\n")[0] }); }
await stopD(); await stopP(); await cD.close(); await cP.close(); await b.close();
writeFileSync(`${OUT}/marks.json`, JSON.stringify({ code, start: tD / 1000, marks }, null, 1));
console.log("done", code);
