// Full tour of the live app in WebKit at iPhone 15 size (393 x 852, 3x), ?t=internal, made-up plate and example.com emails.
// Every main screen is saved as a full iPhone screen. Usage: node tour.mjs <outdir>
import { webkit, chromium, devices } from "playwright";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "/tmp/ms_tour";
const REPO = process.env.REPO_DIR || decodeURIComponent(new URL("..", import.meta.url).pathname);
// LANG=ar runs the same tour in Arabic (right to left); every button is found by its Arabic text from src/lib/ar.ts.
const LANG = process.env.LANG_UI || "en";
const AR = JSON.parse(readFileSync(new URL("./ar-lines.json", import.meta.url), "utf8"));
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tr = (s) => (LANG === "ar" ? AR[s] ?? Object.entries(AR).find(([k]) => k.startsWith(s))?.[1] ?? s : s);
const rx = (s) => { const k = LANG === "ar" ? (AR[s] ? s : Object.keys(AR).find((k) => k.startsWith(s)) || s) : s; const t = LANG === "ar" ? AR[k] ?? s : k;
  return new RegExp(esc(t).replace(/\\\{[a-z]+\\\}/gi, ".*")); };
const IMG = REPO + "docs/demo-assets/";
mkdirSync(OUT, { recursive: true });
const b = await (process.env.ENGINE === "chromium" ? chromium : webkit).launch();  // chromium on Linux runners: Stripe never loads in WebKit there
const dark = process.env.DARK === "1";
// THEME=dark | auto = the choice made on Home (default: none made, so the app must be light even with DARK=1, a phone in dark mode).
// Every screenshot also checks that the page, its top bar and every frame drawn since it opened have the right colours.
const THEME = process.env.THEME || "", WANT = THEME === "dark" || (THEME === "auto" && dark) ? "dark" : "light";
const BG = { light: "rgb(255, 255, 255)", dark: "rgb(28, 24, 20)" }, BAR = { light: "#ffffff", dark: "#1c1814" };
const DEV = devices[process.env.DEVICE || "iPhone 15"];
// ZOOM=1.5 = Safari's page zoom (aA menu, "larger text" for web pages): the page lays out in a viewport 1.5x narrower, drawn 1.5x bigger
const Z = +(process.env.ZOOM || 1), ZV = Z === 1 ? {} : { viewport: { width: Math.round(DEV.viewport.width / Z), height: Math.round(DEV.viewport.height / Z) }, deviceScaleFactor: DEV.deviceScaleFactor * Z };
const mk = async () => { const c = await b.newContext({ ...DEV, ...(process.env.FULL ? { viewport: DEV.screen } : {}), ...ZV, colorScheme: dark ? "dark" : "light" });
  if (process.env.NO_LANG !== "1") await c.addInitScript((l) => { try { localStorage.setItem("ms_lang", l); } catch {} }, LANG);
  await c.addInitScript((v) => {
    try { if (v) localStorage.setItem("ms_theme", v); } catch {}
    window.__seen = {}; const f = () => { if (document.body) { const k = getComputedStyle(document.body).backgroundColor + " / " + getComputedStyle(document.documentElement).backgroundColor; window.__seen[k] = (window.__seen[k] || 0) + 1; } requestAnimationFrame(f); }; requestAnimationFrame(f);
  }, THEME);
  return c.newPage(); };
const D = await mk(), P = await mk();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toLocaleTimeString("en-GB"), ...a);
const fails = [];
const shot = async (p, n) => { await sleep(700); await p.screenshot({ path: `${OUT}/${n}.png` }); log("shot", n);
  const c = await p.evaluate(() => ({ theme: document.documentElement.dataset.theme, bar: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content).join(), seen: window.__seen || {} }));
  const odd = Object.keys(c.seen).filter((k) => k !== `${BG[WANT]} / ${BG[WANT]}`);
  if (c.theme !== WANT || c.bar !== BAR[WANT] || odd.length) { fails.push(`${n}: colours ${JSON.stringify(c)}`); log("COLOURS WRONG", n, JSON.stringify(c)); } };
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: typeof t === "string" ? rx(t) : t }).first();
const txt = (p, t) => p.getByText(typeof t === "string" ? rx(t) : t).filter({ visible: true }).first();
async function step(name, fn) { try { await fn(); } catch (e) { fails.push(name + ": " + e.message.split("\n")[0]); log("FAIL", name, e.message.split("\n")[0]); } }
async function signup(p, path, name, email) {
  await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" });
  await p.fill("#beta-name", name); await p.fill("#beta-email", email);
  await p.locator("form[data-beta-private] input[type=checkbox]").check();
}
let code = "", id = "", token = "";
await step("first open: the phone's language", async () => {
  // No question at the start: an Arabic phone opens in Arabic, any other phone in English; the switch on Home flips it.
  for (const [loc, want] of [["ar-AE", "rtl"], ["en-US", "ltr"]]) {
    const c = await b.newContext({ ...DEV, locale: loc, colorScheme: dark ? "dark" : "light" }); const F = await c.newPage();
    await F.goto(BASE + "/?t=internal", { waitUntil: "networkidle" }); await sleep(800); await shot(F, `00-first-open-${loc}`);
    const dir = await F.evaluate(() => document.documentElement.dir || "ltr"); log("phone", loc, "opens", dir);
    if (dir !== want) throw new Error(`${loc} phone opened ${dir}`);
    if (await F.locator(".ios-alert").count()) throw new Error("a language question was shown");
    await F.locator(".ios-lang-switch").click(); await sleep(600);
    const dir2 = await F.evaluate(() => document.documentElement.dir || "ltr"); log("after the switch", dir2);
    if (dir2 === want) throw new Error("the switch on Home did nothing");
    await shot(F, `00b-switched-${loc}`); await c.close();
  }
});
await step("home", async () => { await D.goto(BASE + "/?t=internal", { waitUntil: "networkidle" }); await shot(D, "01-home"); });
await step("photographer sign-up + duty", async () => {
  await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com");
  await btn(P, "Continue").click();
  await btn(P, "Get a photographer code").click();
  await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
  await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await txt(P, "You are on duty").waitFor();
  await shot(P, "05-photographer-on-duty");
});
await step("driver sign-up", async () => {
  await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com");
  await shot(D, "02-driver-signup");
  await btn(D, "Continue").click();
  await typePlate(D, "DUBAI G 47213");
  await D.locator("label.panel input[type=checkbox], input[type=checkbox]").last().check();
  await shot(D, "02b-driver-plate");
  await btn(D, "Get my code").click(); await D.locator("#colour").waitFor(); await D.waitForURL(/\/driver\/code\?code=MS-/);
  code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0]; log("code", code);
  await D.fill("#colour", "White"); await D.fill("#model", "Land Cruiser");
  await shot(D, "03-driver-code-request");
});
await step("request", async () => {
  await btn(D, "Request a photographer").click(); await txt(D, "Waiting for a photographer").waitFor();
  await shot(D, "04-driver-waiting");
});
await step("photographer accepts", async () => {
  await txt(P, "White Land Cruiser").waitFor({ timeout: 30000 });
  await shot(P, "06-photographer-request-in");
  await P.locator("div:visible, li:visible").filter({ hasText: code }).filter({ has: P.locator("button", { hasText: rx("Accept") }) }).last().locator("button").filter({ hasText: rx("Accept") }).first().click();
  await txt(P, "DUBAI G 47213").first().waitFor();
  await shot(P, "07-photographer-accepted");
  await D.getByText(/accepted|قبل الطلب/).filter({ visible: true }).first().waitFor({ timeout: 20000 }); await shot(D, "04b-driver-accepted");
});
await step("upload", async () => {
  await btn(P, "Start shooting").click(); await sleep(1500);
  await btn(P, "Upload photos").click();
  await P.locator("main:visible input[type=file]").setInputFiles([IMG + "suv-madeup.jpg", IMG + "two-cars-madeup.jpg"]);
  await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => /^(Upload \d+ photos?|ارفع)/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
  await shot(P, "08-photographer-upload");
  await P.locator("button").filter({ hasText: /^(Upload \d+ photos?|ارفع (صور|\d))/ }).first().click();
  await P.waitForFunction(() => /\d+ photos? sent to|أُرسلت/.test(document.body.innerText), null, { timeout: 180000 });
  await shot(P, "08b-photographer-sent");
  if (await P.locator("#fb-wrong").count()) await btn(P, "Not now").click().catch(() => {});
  await btn(P, "Mark as done").click().catch(() => {});
});
const up = Date.now();
await step("erase + ready", async () => {
  await D.locator("a").filter({ hasText: rx("See your photos") }).waitFor({ timeout: 15 * 60 * 1000 });
  log("ready", Math.round((Date.now() - up) / 1000), "s after upload");
  await shot(D, "09-driver-ready");
});
await step("gallery", async () => {
  await D.locator("a").filter({ hasText: rx("See your photos") }).click();
  await D.locator(`img[alt="${tr("Your car on the dune")}"]:visible`).first().waitFor();
  await shot(D, "10-gallery");
});
await step("no review before buying", async () => { await sleep(9000); if (await txt(D, "Would you come back to Tal Moreeb").count()) throw new Error("the review covered the photos"); });
await step("back to the code", async () => {
  const back = async (want) => { await D.locator(".ios-nav button.ios-plain:visible").first().click(); await D.waitForURL((u) => u.pathname + u.search === want, { timeout: 10000 }); await sleep(500); };
  await back("/driver/request?code=" + code); await back("/driver/code?code=" + code); await shot(D, "10b-code-asked"); await back("/driver"); await shot(D, "20-driver-home");
  await D.locator(`a[href="/c/${code}"]:visible`).first().click(); await D.locator(`img[alt="${tr("Your car on the dune")}"]:visible`).first().waitFor();
});
await step("buy with test card", async () => {
  const g = await D.evaluate(async (c) => (await (await fetch("/api/gallery?code=" + c, { cache: "no-store" })).json()), code);
  id = g.photos[0].id;
  await btn(D, "Buy this photo").click();
  await txt(D, "Test payment, no money moves.").waitFor();
  await sleep(4000);
  const sc = txt(D, "Pay with a test card instead"); if (await sc.count()) await sc.click();
  // The card form's frame, found by its number box: its title is in the app's language.
  let f = null; for (let i = 0; i < 60 && !f; i++) { for (const x of D.frames()) if (await x.locator('input[name="number"]').count().catch(() => 0)) f = x; if (!f) await sleep(500); }
  if (!f) throw new Error("no card form");
  await f.locator('input[name="number"]').waitFor({ timeout: 30000 });
  await sleep(1500); await shot(D, "12a-pay-sheet-empty");
  await f.locator('input[name="number"]').fill("4242424242424242"); await f.locator('input[name="expiry"]').fill("12 / 30"); await f.locator('input[name="cvc"]').fill("123");
  if (await f.locator('input[name="postalCode"]').count()) await f.locator('input[name="postalCode"]').fill("12345");
  await shot(D, "12-pay-sheet");
  await btn(D, "Pay AED").click();
  await txt(D, "Download photo").first().waitFor({ timeout: 60000 });
  await D.waitForFunction(() => [...document.images].every((i) => i.complete)); await D.evaluate(() => scrollTo(0, 0)); await shot(D, "13-bought");
});
await step("review, once, after buying", async () => {
  await txt(D, "Would you come back to Tal Moreeb").waitFor({ timeout: 30000 }); await shot(D, "11-feedback"); await btn(D, "Not now").click(); await sleep(600);  // once, a while after the bought photo has been on the screen
});
await step("photographer sees sale", async () => { await P.getByText(/Sold: a photo for|بيعت صورة/).filter({ visible: true }).waitFor({ timeout: 30000 }); await shot(P, "14-photographer-sale"); });
await step("album", async () => {
  await D.locator("[role=switch]:visible").first().click(); await D.locator("[role=switch][aria-checked=true]:visible").first().waitFor({ timeout: 30000 });
  await btn(D, "Climb card").click(); await D.locator(`img[alt="${tr("My climb card")}"]:visible`).waitFor({ timeout: 40000 }); await shot(D, "13b-card"); await btn(D, "Close").click();
  await D.goto(BASE + "/album", { waitUntil: "networkidle" }); await D.getByText(/Climb on|صعود يوم/).filter({ visible: true }).first().waitFor();
  await shot(D, "15-album");
});
await step("share with plate hidden", async () => {
  await btn(D, "Share").click();
  await D.getByText(/Hide my plate|couldn't find a number plate|أخفِ لوحتي|لوحة/).filter({ visible: true }).first().waitFor({ timeout: 20000 });
  await shot(D, "16-share-sheet");
  const j = await D.evaluate(async ({ code, id }) => (await (await fetch("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, id, hidePlate: true }) })).json()), { code, id });
  token = j.token; log("share hidePlate", j.hidePlate);
  await btn(D, "Close").click().catch(() => {});
});
await step("shared page", async () => {
  const S = await mk(); await S.goto(BASE + "/s/" + token, { waitUntil: "networkidle" });
  await S.waitForFunction(() => [...document.querySelectorAll("img")].some((i) => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });
  await shot(S, "17-shared-page");
});
await step("book", async () => {
  await D.goto(BASE + "/book", { waitUntil: "networkidle" }); await D.locator("button[aria-pressed]:visible").first().waitFor();
  await D.locator("button[aria-pressed]:visible").first().click();
  for (const [id, v] of [["#b-colour", "White"], ["#b-model", "Land Cruiser"]]) { const f = D.locator(id); if (await f.count() && !(await f.inputValue())) await f.fill(v); }
  await btn(D, "Sunset").click().catch(() => {});
  await shot(D, "18-book");
  await btn(D, /^(Book |احجز .+، )/).click(); await txt(D, "Waiting for a photographer").first().waitFor({ timeout: 30000 });
  await shot(D, "18b-booked");
});
await step("photographer booked ahead", async () => {
  await P.goto(BASE + "/photographer", { waitUntil: "networkidle" });
  await txt(P, "Climbs booked ahead").waitFor({ timeout: 30000 });
  await txt(P, "Climbs booked ahead").scrollIntoViewIfNeeded(); await shot(P, "19-photographer-booked-ahead");
  await btn(P, "Accept").click(); await txt(P, "Your booked climbs").waitFor({ timeout: 20000 });
});
await step("settings", async () => {
  await D.goto(BASE + "/settings", { waitUntil: "networkidle" }); await txt(D, "Take the photos myself").waitFor(); await shot(D, "23-settings");
  await P.goto(BASE + "/photographer/settings", { waitUntil: "networkidle" }); await txt(P, "Switch code").waitFor(); await shot(P, "24-photographer-settings");
  // Both switchers, there and back.
  const flip = async (group, n) => { await D.locator(".ios-switcher:visible").nth(group).locator("button").nth(n).click(); await sleep(400); };
  const st = () => D.evaluate(() => [document.documentElement.dir || "ltr", document.documentElement.dataset.theme]);
  const was = await st(); await flip(0, LANG === "ar" ? 0 : 1); await flip(1, 1); const now = await st();
  if (now[0] === was[0] || now[1] !== "dark") throw new Error("switchers: " + JSON.stringify([was, now]));
  await flip(0, LANG === "ar" ? 1 : 0); await flip(1, THEME === "dark" ? 1 : THEME === "auto" ? 2 : 0);
});
await step("privacy", async () => { await D.goto(BASE + "/privacy", { waitUntil: "networkidle" }); await txt(D, "Our server reads the plate").waitFor({ timeout: 15000 }); await txt(D, "Our server reads the plate").scrollIntoViewIfNeeded(); await shot(D, "21-privacy"); });
await step("how it works", async () => { await D.goto(BASE + "/demo", { waitUntil: "networkidle" }); await shot(D, "22-how-it-works"); });
await step("deck shots", async () => {
  await P.goto(BASE + "/photographer", { waitUntil: "networkidle" }); await txt(P, "You are on duty").first().waitFor(); await P.evaluate(() => scrollTo(0, 0)); await shot(P, "deck-duty");
  await D.goto(BASE + "/album", { waitUntil: "networkidle" }); await D.getByText(/Climb on|صعود يوم/).filter({ visible: true }).first().waitFor(); await D.waitForFunction(() => [...document.images].every((i) => i.complete)); await shot(D, "deck-album");
  await D.goto(BASE + "/book", { waitUntil: "networkidle" }); await D.locator("button[aria-pressed]:visible").first().waitFor(); await D.locator("button[aria-pressed]:visible").first().click(); await btn(D, "Sunset").click().catch(() => {}); await D.evaluate(() => scrollTo(0, 0)); await shot(D, "deck-book");
});
if (false) await step("admin", async () => {
  const env = readFileSync(REPO + ".env.local", "utf8"); const pw = env.match(/^ADMIN_PASSWORD="?([^"\n]+)"?/m)[1];
  const A = await mk(); await A.goto(BASE + "/admin", { waitUntil: "networkidle" });
  await A.locator("#pw").waitFor({ timeout: 30000 }); await shot(A, "21-admin-login");
  await A.fill("#pw", pw); await A.keyboard.press("Enter");
  await A.getByText("Funnel").filter({ visible: true }).first().waitFor({ timeout: 30000 }); await shot(A, "22-admin-overview");
});
writeFileSync(`${OUT}/result.json`, JSON.stringify({ code, id, token, fails, at: new Date().toISOString() }));
log("FAILS", fails.length, JSON.stringify(fails));
await b.close();
