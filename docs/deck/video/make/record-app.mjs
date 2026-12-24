// Films the app for the slide 4 video: one real run, two phones in WebKit (Safari's engine) at iPhone 15 size, 3x.
// The app under test runs from LOCAL; the driver's phone sees it at the live address, because Apple Pay only shows there.
// The payment itself is the live site's own Stripe test mode. Team test accounts, made-up plate, ?t=internal.
// Usage: LOCAL=http://localhost:3311 node record-app.mjs <outdir> <photo> [photo...]
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const { webkit, devices } = createRequire(process.cwd() + "/")("playwright");
const LIVE = "https://moreeb-shots.abuqamar.dev", LOCAL = process.env.LOCAL || LIVE;
const [OUT, ...PHOTOS] = process.argv.slice(2);
const CAR = { colour: "Black", model: "Jetour T2", place: "DUBAI", letters: "G", number: "47213", removeOthers: true, agreedAt: new Date().toISOString() };
const b = await webkit.launch();
const opts = { ...devices["iPhone 15"], viewport: { width: 393, height: 806 }, locale: "en-US", colorScheme: "light", serviceWorkers: "block" };
const cD = await b.newContext(opts), cP = await b.newContext(opts);
const noAsk = () => { try { localStorage.setItem("ms_lang", "en"); for (const k of ["ms_fb"]) localStorage.setItem(k, "1"); } catch {} };
for (const c of [cD, cP]) await c.addInitScript(noAsk);
await cD.addInitScript((car) => { try { if (!localStorage.getItem("ms_car")) localStorage.setItem("ms_car", JSON.stringify(car)); } catch {}
  // this test browser has no wallet; say it can pay, as an iPhone does, so Stripe draws its own Apple Pay button
  class S { static canMakePayments() { return true; } static canMakePaymentsWithActiveCard() { return Promise.resolve(true); } static supportsVersion() { return true; } static applePayCapabilities() { return Promise.resolve({ paymentCredentialStatus: "paymentCredentialsAvailable" }); } begin() {} abort() {} addEventListener() {} }
  try { Object.defineProperty(window, "ApplePaySession", { value: S, configurable: true }); } catch {} }, CAR);
if (LOCAL !== LIVE) await cD.route((u) => u.origin === LIVE && !u.pathname.startsWith("/api/pay"), async (r) => {
  try { const x = await r.fetch({ url: r.request().url().replace(LIVE, LOCAL), maxRedirects: 0 }); await r.fulfill({ response: x }); } catch { await r.abort().catch(() => {}); } });
const D = await cD.newPage(), P = await cP.newPage();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), marks = [];
function film(page, who) {
  mkdirSync(`${OUT}/${who}`, { recursive: true }); const list = []; let n = 0, on = true;
  const loop = (async () => { while (on) { const t = Date.now() / 1000; try { const buf = await page.screenshot({ type: "jpeg", quality: 90, scale: "device", timeout: 5000 }); const f = `${String(n++).padStart(5, "0")}.jpg`; writeFileSync(`${OUT}/${who}/${f}`, buf); list.push({ f, t }); } catch { await sleep(40); } } })();
  return async () => { on = false; await loop; writeFileSync(`${OUT}/${who}.json`, JSON.stringify(list)); };
}
const mark = (who, beat, box) => { marks.push({ who, beat, t: Date.now() / 1000, box }); console.log(who, beat, box ? JSON.stringify(box) : ""); };
const seen = (p, l, ms = 60000) => l.filter({ visible: true }).first().waitFor({ timeout: ms });
const btn = (p, t) => p.locator("button:visible, a:visible, label:visible").filter({ hasText: t }).first();
async function tap(p, who, beat, l, settle = 700) { await l.scrollIntoViewIfNeeded(); await sleep(settle); const x = await l.boundingBox(); mark(who, beat, x && [x.x + x.width / 2, x.y + x.height / 2]); await l.click(); }
async function signup(p, url, name, email) { await p.goto(url + "?t=internal", { waitUntil: "load" }); await p.locator("#beta-name").waitFor(); await p.fill("#beta-name", name); await p.fill("#beta-email", email); await p.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(p, "Continue").click(); }
// a full iPhone 15 screen for the deck
const tall = async (p, name) => { await p.setViewportSize({ width: 393, height: 852 }); await sleep(1500); await p.screenshot({ path: `${OUT}/deck-${name}.png`, scale: "device" }); await p.setViewportSize(opts.viewport); };
const stops = [];
try {
  await signup(P, LOCAL + "/photographer", "Saeed", "demo.photographer@example.com");
  await P.locator("[role=switch]:visible").first().waitFor(); await P.locator("[role=switch]:visible").first().click(); await seen(P, P.getByText(/Drivers can book you/)); await sleep(1500);
  await signup(D, LIVE + "/driver", "Demo Driver", "demo.driver@example.com"); await btn(D, "Book a photographer here").waitFor(); await sleep(3500);
  await tall(D, "map"); await sleep(2500);
  stops.push(film(D, "D"), film(P, "P")); await sleep(800);
  mark("D", "map"); mark("P", "jobs empty"); await sleep(1800);
  await tap(D, "D", "tap book here", btn(D, "Book a photographer here")); await btn(D, "Book for now").waitFor(); mark("D", "book page"); await sleep(1500);
  await tap(D, "D", "tap book now", btn(D, "Book for now")); await seen(D, D.getByText(/name shows here as soon as/)); mark("D", "finding");
  const job = P.getByText("Black Jetour T2"); await seen(P, job); mark("P", "job in"); await sleep(2200);
  const acc = P.locator("li:visible, div:visible").filter({ hasText: "Black Jetour T2" }).filter({ has: P.locator("button", { hasText: "Accept" }) }).last().locator("button", { hasText: "Accept" }).first();
  await tap(P, "P", "tap accept", acc); await seen(P, P.getByText("Your jobs")); mark("P", "accepted"); await sleep(900);
  await tap(P, "P", "tap job", P.locator("a:visible").filter({ hasText: "Black Jetour T2" }).first()); await seen(P, P.getByText("Look for this plate")); mark("P", "plate"); await sleep(2500);
  await seen(D, D.getByText(/is coming to you/), 20000); mark("D", "coming"); await sleep(1500);
  await tap(P, "P", "tap add", btn(P, "Add photos"));  await P.locator("main input[type=file]").first().setInputFiles(PHOTOS);
  await btn(P, /^Send \d+ photo/).waitFor({ timeout: 60000 }); await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^Send \d+ photo/.test(e.textContent.trim()) && !e.disabled)); mark("P", "photos in"); await sleep(1800);
  await tap(P, "P", "tap send", btn(P, /^Send \d+ photo/)); await seen(P, P.getByText(/\d+ photos? sent/), 180000); mark("P", "sent"); const up = Date.now(); await sleep(2500);
  await seen(D, D.getByText("See my photos"), 600000); mark("D", "ready " + ((Date.now() - up) / 1000).toFixed(1)); await sleep(1500);
  await btn(P, "Done").click().catch(() => {});
  await tap(D, "D", "tap see", btn(D, "See my photos")); await seen(D, D.locator('img[alt="Your car on the dune"]')); await D.waitForFunction(() => [...document.images].every((i) => i.complete)); 
  // the app shows the photos in the order they were finished: go to the one with the warmest sky, the sunset
  const which = await D.evaluate(async () => { const l = [...document.querySelectorAll('img[alt="Your car on the dune"]')].map((e) => { const c = document.createElement("canvas"); c.width = c.height = 40; const x = c.getContext("2d"); x.drawImage(e, 0, 0, 40, 40); const d = x.getImageData(0, 10, 40, 8).data; let w = 0; for (let i = 0; i < d.length; i += 4) w += d[i] - d[i + 2]; return w; }); return l.indexOf(Math.max(...l)); });
  const toPhoto = (top) => D.locator('img[alt="Your car on the dune"]').nth(which).evaluate((e, t) => window.scrollTo({ top: t === null ? 0 : e.getBoundingClientRect().top + scrollY - t, behavior: "instant" }), top);
  if (which) await toPhoto(60); console.log("sunset is photo", which + 1); await sleep(1200); mark("D", "photos"); await sleep(2500);
  const n = await D.locator('img[alt="Your car on the dune"]').count(); mark("D", "count " + n);
  const buys = D.locator("button:visible").filter({ hasText: "Buy this photo" });
  await D.locator('img[alt="Your car on the dune"]').nth(which).evaluate((e) => window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 60, behavior: "smooth" })); await sleep(1800); mark("D", "one photo"); await sleep(1500);
  await tap(D, "D", "tap buy", buys.nth(which)); await seen(D, D.getByText("Test payment, no money moves.", { exact: true })); mark("D", "sheet");
  await btn(D, "Pay with a test card instead").waitFor({ timeout: 30000 }).then(() => mark("D", "apple pay shown")).catch(() => mark("D", "NO apple pay"));
  await sleep(3000); const w = await D.locator("iframe").evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [e.title, r.x, r.y, r.width, r.height]; })); console.log(JSON.stringify(w)); marks.push({ iframes: w });
  await btn(D, "Pay with a test card instead").click().catch(() => {});
  const f = D.frameLocator('iframe[title*="Secure payment input"]').first(); await f.locator('input[name="number"]').waitFor({ timeout: 45000 });
  await f.locator('input[name="number"]').pressSequentially("4242424242424242", { delay: 40 }); await f.locator('input[name="expiry"]').pressSequentially("1230", { delay: 60 }); await f.locator('input[name="cvc"]').pressSequentially("123", { delay: 60 });
  if (await f.locator('input[name="postalCode"]').count()) await f.locator('input[name="postalCode"]').fill("12345");
  await btn(D, /^Pay AED/).click(); await seen(D, D.getByText("Download photo"), 90000); await D.waitForFunction(() => [...document.images].every((i) => i.complete)); await sleep(1200); mark("D", "bought"); await sleep(1500);
  await toPhoto(which ? 60 : null); await sleep(900); mark("D", "bought view"); await sleep(1500);
  await P.goto(LOCAL + "/photographer"); await seen(P, P.getByText(/to you/), 30000); mark("P", "sale"); await sleep(3000);
  for (const x of stops.splice(0)) await x();
  await tall(P, "jobs");
  await P.locator("[role=switch]:visible").first().click(); await sleep(1500); console.log("off duty");
} catch (e) { console.log("FAIL", e.message.split("\n").slice(0, 3).join(" | ")); await D.screenshot({ path: OUT + "/failD.png" }).catch(() => {}); await P.screenshot({ path: OUT + "/failP.png" }).catch(() => {}); }
for (const s of stops) await s(); writeFileSync(`${OUT}/marks.json`, JSON.stringify(marks, null, 1)); await b.close(); console.log("done");
