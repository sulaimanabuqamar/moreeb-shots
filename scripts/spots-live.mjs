// The whole path at one hotspot, on the live site, as a team test (?t=internal, made-up plate, example.com emails):
// drive times from the driver, book there, a photographer who ticked the spot accepts, one who didn't never sees it, then ask
// from the car, upload, buy with Stripe's test card, and the spot is collected on Hotspots and in the album.
// Usage: SPOT=fort LANG_UI=ar DEVICE="iPhone SE (3rd gen)" node scripts/spots-live.mjs <outdir>
import { webkit, chromium, devices } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "out", SPOT = process.env.SPOT || "fort", LANG = process.env.LANG_UI || "en";
const REPO = decodeURIComponent(new URL("..", import.meta.url).pathname), AR = JSON.parse(readFileSync(new URL("./ar-lines.json", import.meta.url), "utf8"));
const NAME = { "dune-road": "The Dune desert road", fort: "Dhafeer Fort", tropic: "Tropic of Cancer sign", museum: "Emirates National Auto Museum", moreeb: "Tal Moreeb" }[SPOT];
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), tr = (s) => (LANG === "ar" ? AR[s] ?? s : s);
mkdirSync(OUT, { recursive: true });
const b = await (process.env.ENGINE === "chromium" ? chromium : webkit).launch(), DEV = devices[process.env.DEVICE || "iPhone 15 Pro Max"];
const mk = async () => { const c = await b.newContext({ ...DEV, geolocation: { latitude: 24.4539, longitude: 54.3773 }, permissions: ["geolocation"] }); await c.addInitScript((l) => { try { localStorage.setItem("ms_lang", l); } catch {} }, LANG); return c.newPage(); };
const D = await mk(), P = await mk(), Q = await mk(); // the driver, a photographer who works at the spot, and one who doesn't
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: typeof t === "string" ? new RegExp(esc(tr(t))) : t }).first();
const txt = (p, t) => p.getByText(typeof t === "string" ? new RegExp(esc(tr(t))) : t).filter({ visible: true }).first();
const shot = async (p, n) => { await sleep(600); await p.screenshot({ path: `${OUT}/${n}.png` }); };
let bad = 0;
const line = async (name, fn) => { try { const n = await fn(); console.log("PASS ", name, n || ""); } catch (e) { bad++; console.log("FAIL ", name, String(e.message).split("\n")[0].slice(0, 160)); try { await D.screenshot({ path: `${OUT}/FAIL-driver.png` }); await P.screenshot({ path: `${OUT}/FAIL-photographer.png` }); } catch {} } };
const must = (ok, why) => { if (!ok) throw new Error(why); };
const api = (p, path, body) => p.evaluate(async ([u, b]) => { const r = await fetch(u, b ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) } : { cache: "no-store" }); return { status: r.status, ...(await r.json()) }; }, [path, body]);
const signup = async (p, path, name, email) => { await p.goto(`${BASE}${path}?t=internal`, { waitUntil: "networkidle" }); await p.fill("#beta-name", name); await p.fill("#beta-email", email); await p.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(p, "Continue").click(); };
const pid = {}; let code = "", bid = 0;
const duty = async (p, who, name) => {
  await signup(p, "/photographer/new", `Demo ${name}`, `demo.${who}@example.com`); await btn(p, "Get a photographer code").click(); await btn(p, "Start shooting").waitFor({ timeout: 60000 }); await btn(p, "Start shooting").click();
  await p.fill("#duty-name", name); await p.locator("[role=switch]:visible").first().click(); await txt(p, "You are on duty").waitFor(); pid[who] = await p.evaluate(() => localStorage.getItem("ms_pid"));
};
const sees = async (p, who) => { const v = await api(p, `/api/request?pid=${pid[who]}`); return { bookings: v.bookings.open.map((x) => Number(x.id)), codes: v.open.map((x) => x.code), v }; };

await line("two photographers on duty; both start with Tal Moreeb only", async () => {
  await duty(P, "p1", "Saeed"); await duty(Q, "p2", "Hamdan");
  for (const [p, w] of [[P, "p1"], [Q, "p2"]]) must(JSON.stringify((await api(p, `/api/spots?pid=${pid[w]}`)).spots) === '["moreeb"]', "not only Tal Moreeb at the start");
});
await line("the first one ticks the spot in Settings", async () => {
  await P.locator('a[href="/photographer/settings"]:visible').click(); const row = P.locator("label.ios-row:visible").filter({ hasText: tr(NAME) }); await row.waitFor();
  if (SPOT !== "moreeb") { await sleep(800); await row.click(); await sleep(1500); } await row.scrollIntoViewIfNeeded(); await shot(P, "1-where-can-you-work");
  must((await api(P, `/api/spots?pid=${pid.p1}`)).spots.includes(SPOT), "not saved"); await P.reload({ waitUntil: "networkidle" }); await sleep(800); must(await row.locator("input").isChecked(), "the tick is gone after a reload");
  await P.locator('a[href="/photographer"]:visible').first().click(); await txt(P, "You are on duty").waitFor();
});
await line("driver: Book, Where, Hotspots, drive times from Abu Dhabi city", async () => {
  await signup(D, "/book", "Demo Driver", "demo.driver@example.com"); await D.locator(".book-where:visible").click(); await D.waitForURL(/\/hotspots$/); await shot(D, "2-hotspots");
  const s = await api(D, "/api/spots?uid=none"); must(Object.keys(s.cover).length === 5, "no cover"); await btn(D, "Show drive times from me").click();
  const t = await D.getByText(LANG === "ar" ? /من موقعك/ : /from you$/).filter({ visible: true }); await t.first().waitFor(); must((await t.count()) === 5, "not five times"); const all = await t.allInnerTexts(); await shot(D, "3-hotspots-from-me"); return `${all.join(" / ")}; photographers ${JSON.stringify(s.cover)}`;
});
await line("the spot's page, then book there", async () => {
  await D.locator(`.spots a[href="/hotspots/${SPOT}"]:visible`).click(); await D.waitForURL(new RegExp(`/hotspots/${SPOT}$`)); await txt(D, "Stay on the road. Sand needs a 4x4 and a second car.").waitFor(); await D.waitForFunction(() => [...document.querySelectorAll(".spot-hero")].some((i) => i.offsetParent && i.complete && i.naturalWidth > 0)); await shot(D, "4-spot");
  await btn(D, "Book a photographer here").click(); await D.waitForURL(new RegExp(`/book\\?spot=${SPOT}`)); must((await D.locator(".book-where:visible").innerText()).includes(tr(NAME)), "Where shows another place");
  await D.locator(".book-days button:visible").nth(2).click(); await btn(D, "Sunset").click(); await D.fill("#b-colour:visible", "White"); await D.fill("#b-model:visible", "Land Cruiser"); await D.evaluate(() => (document.activeElement?.blur(), scrollTo(0, 0))); await shot(D, "5-book");
  await btn(D, /^(Book (Sat|Sun)|احجز (السبت|الأحد))/).click(); await txt(D, "Waiting for a photographer").waitFor({ timeout: 30000 });
  bid = Number(((await sees(P, "p1")).bookings).at(-1)); must(bid, `the photographer does not see the booking`); return `booking ${bid}`;
});
await line("the photographer who didn't tick it doesn't see the booking and can't take it", async () => {
  if (SPOT === "moreeb") return "skipped for Tal Moreeb";
  must(!(await sees(Q, "p2")).bookings.includes(bid), "it is listed"); await sleep(4500); must(!(await Q.locator("main:visible").innerText()).includes(tr(NAME)), "it is on the screen");
  const r = await api(Q, "/api/request", { action: "accept-booking", pid: pid.p2, id: bid }); must(r.status === 409, `accepting gave ${r.status}`);
});
await line("the photographer who ticked it accepts; the driver sees the name", async () => {
  const row = P.locator(".ios-row:visible").filter({ hasText: tr(NAME) }).filter({ has: P.locator("button") }).last(); await row.waitFor({ timeout: 20000 }); await row.scrollIntoViewIfNeeded(); await shot(P, "6-booked-ahead"); await row.locator("button").click(); await txt(P, "Your booked climbs").waitFor({ timeout: 20000 });
  await D.reload({ waitUntil: "networkidle" }); await D.getByText(/Saeed accepted|قبل الطلب/).filter({ visible: true }).first().waitFor({ timeout: 20000 });
});
await line("driver asks from the car at the spot", async () => {
  await D.goto(BASE + "/driver/new", { waitUntil: "networkidle" }); await typePlate(D, "DUBAI G 47213"); await D.locator("input[type=checkbox]:visible").last().check(); await btn(D, "Get my code").click(); await D.locator("#colour:visible").waitFor();
  code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0]; must((await D.locator("#spot:visible").inputValue()) === "moreeb", "the ask doesn't start at Tal Moreeb");
  await D.selectOption("#spot:visible", SPOT); await D.fill("#colour:visible", "White"); await D.fill("#model:visible", "Land Cruiser"); await shot(D, "7-ask"); await btn(D, "Request a photographer").click(); await txt(D, "Waiting for a photographer").waitFor();
  must((await sees(P, "p1")).codes.includes(code), "the photographer there doesn't see it");
  if (SPOT !== "moreeb") { must(!(await sees(Q, "p2")).codes.includes(code), "the other photographer sees it"); const r = await api(Q, "/api/request", { action: "accept", pid: pid.p2, code }); must(r.status === 409, `the other one's accept gave ${r.status}`); }
  return code;
});
await line("accepted, and both are told where to meet", async () => {
  await P.locator(".ios-row:visible").filter({ hasText: code }).locator("button").click({ timeout: 20000 }); await txt(P, "DUBAI G 47213").waitFor({ timeout: 20000 }); await shot(P, "8-accepted");
  await D.getByText(/Saeed accepted|قبل الطلب/).filter({ visible: true }).first().waitFor({ timeout: 20000 }); await shot(D, "9-driver-accepted");
  if (SPOT !== "moreeb") await D.getByText(LANG === "ar" ? /سيقابلك Saeed/ : /Saeed will meet you/).filter({ visible: true }).waitFor(); else await D.getByText(/foot of the dune|أسفل الكثيب/).filter({ visible: true }).waitFor();
});
await line("upload two photos, ready", async () => {
  await btn(P, "Upload photos").click(); await P.locator("main:visible input[type=file]").setInputFiles([REPO + "docs/demo-assets/suv-madeup.jpg", REPO + "docs/demo-assets/two-cars-madeup.jpg"]);
  const u = P.locator("main:visible .ios-cta button"); await P.waitForFunction(() => [...document.querySelectorAll("main .ios-cta button")].some((e) => e.offsetParent && !e.disabled && /2|صورتين/.test(e.textContent)), null, { timeout: 90000 }); await u.click();
  await P.waitForFunction(() => /\d+ photos? sent to|أُرسلت/.test(document.body.innerText), null, { timeout: 180000 }); const t = Date.now();
  await btn(D, "See your photos").waitFor({ timeout: 8 * 60000 }); const s = Math.round((Date.now() - t) / 1000); await btn(D, "See your photos").click(); await btn(D, "Buy this photo").waitFor({ timeout: 30000 }); return `${s} s after upload`;
});
await line("not collected before buying", async () => must(!(await api(D, "/api/album?uid=" + (await D.evaluate(() => localStorage.getItem("ms_uid"))))).spots.length, "collected already"));
await line("buy with the test card", async () => {
  await btn(D, "Buy this photo").click(); await txt(D, "Test payment, no money moves.").waitFor(); await sleep(4000); const sc = txt(D, "Pay with a test card instead"); if (await sc.count()) await sc.click();
  let f = null; for (let i = 0; i < 60 && !f; i++) { for (const x of D.frames()) if (await x.locator('input[name="number"]').count().catch(() => 0)) f = x; if (!f) await sleep(500); } must(f, "no card form");
  await f.locator('input[name="number"]').fill("4242424242424242"); await f.locator('input[name="expiry"]').fill("12 / 30"); await f.locator('input[name="cvc"]').fill("123"); if (await f.locator('input[name="postalCode"]').count()) await f.locator('input[name="postalCode"]').fill("12345");
  await btn(D, /^(Pay AED|ادفع)/).click(); await txt(D, "Download photo").waitFor({ timeout: 60000 }); await D.locator("[role=switch]:visible").first().click(); await D.locator("[role=switch][aria-checked=true]:visible").first().waitFor({ timeout: 30000 });
  await btn(D, "Climb card").click(); await D.locator(`img[alt="${tr("My climb card")}"]:visible`).waitFor({ timeout: 40000 }); await shot(D, "10-card"); await btn(D, "Close").click();
});
await line("the spot is collected, on Hotspots and in the album", async () => {
  await D.goto(BASE + "/hotspots", { waitUntil: "networkidle" }); await D.getByText(LANG === "ar" ? /أماكنك، 1 من 5/ : /Your spots, 1 of 5/).filter({ visible: true }).waitFor({ timeout: 20000 }); must((await D.locator(`.spots a[href="/hotspots/${SPOT}"] .ios-step.done:visible`).count()) === 1, "the tick is on another spot"); await D.locator(".spots:visible").scrollIntoViewIfNeeded(); await shot(D, "11-collected");
  await D.goto(BASE + "/album", { waitUntil: "networkidle" }); await D.getByText(LANG === "ar" ? /1 من 5/ : /1 of 5/).filter({ visible: true }).waitFor(); const h = await D.locator("h2.prominent:visible").first().innerText(); must(SPOT === "moreeb" ? /Climb on|صعود/.test(h) : h.includes(tr(NAME)), `the album says ${h}`); await D.waitForFunction(() => [...document.images].every((i) => i.complete)); await shot(D, "12-album"); return h;
});
await line("the shared page names the place", async () => {
  const g = await api(D, "/api/gallery?code=" + code), id = g.photos.find((x) => x.sold).id, j = await api(D, "/api/share", { code, id, hidePlate: true }); const S = await mk(); await S.goto(`${BASE}/s/${j.token}`, { waitUntil: "networkidle" }); await shot(S, "13-shared"); const t = await S.locator("h1:visible").innerText(); must(SPOT === "moreeb" ? /Tal Moreeb|تل مرعب/.test(t) : g.spot === SPOT && !/Tal Moreeb|تل مرعب/.test(t), t); return t;
});
console.log(bad ? `FAILS ${bad}` : "ALL PASS", SPOT, LANG, process.env.DEVICE || "iPhone 15 Pro Max", code); await b.close(); process.exit(bad ? 1 : 0);
