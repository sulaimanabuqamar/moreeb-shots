// Phones for the test scripts: Safari's engine at iPhone size, team test accounts only (?t=internal), made-up plates, example.com emails.
// Every account a script makes is noted in out/team-accounts.jsonl; clean-team-tests.mjs then removes what they left.
// SITE=http://localhost:3000 tests a copy on this computer; without it, the live app. ENGINE=chromium where Safari's engine won't do.
import { chromium, webkit } from "playwright";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { typePlate } from "./plate-fields.mjs";

export const LIVE = "https://moreeb-shots.abuqamar.dev";
export const SITE = process.env.SITE || LIVE;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = process.env.OUT || join(ROOT, "out");
export const ASSETS = join(ROOT, "docs/demo-assets/");
export const PHOTOS = [ASSETS + "suv-madeup.jpg", ASSETS + "two-cars-madeup.jpg"];
export const PLATE = "DUBAI G 47213"; // on the white car in both photos
export const DRONE = { photo: ASSETS + "tal-moreeb/from-above-1.jpg", plate: "DUBAI M 63178" }; // its plate is large enough to be read
mkdirSync(OUT, { recursive: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const dubaiDay = (n = 0) => new Date(Date.now() + 4 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const t0 = Date.now();
export const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), ...a);
export const check = (ok, what) => (log(ok ? "PASS" : "FAIL", what), ok || (process.exitCode = 1), ok);

let br;
export const browser = async () => (br ??= await (process.env.ENGINE === "chromium" ? chromium : webkit).launch({ executablePath: process.env.CHROME }));
export const close = () => br?.close();
export const noted = (o) => appendFileSync(join(OUT, "team-accounts.jsonl"), JSON.stringify(o) + "\n");

/** A new phone. w, h: 375 x 667 is an iPhone SE, 430 x 932 an iPhone 15 Pro Max. at: where it is, for live location. shot(name) saves the screen. */
export async function phone({ w = 402, h = 874, lang = "en", dark = false, name = "", scale = 3, storage, at } = {}) {
  const c = await (await browser()).newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: true, hasTouch: true, locale: lang === "ar" ? "ar-AE" : "en-US", timezoneId: "Asia/Dubai", storageState: storage, ...(at ? { geolocation: at, permissions: ["geolocation"] } : {}) });
  await c.addInitScript(([l, d]) => {
    try {
      if (!localStorage.getItem("ms_lang")) localStorage.setItem("ms_lang", l);
      if (d) localStorage.setItem("ms_theme", "dark");
      localStorage.setItem("ms_fb", "x"); // the review stays closed
    } catch {}
  }, [lang, dark]);
  const p = await c.newPage();
  p.setDefaultTimeout(20000);
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(`${new URL(p.url()).pathname}: ${String(e?.stack || e?.message || e).slice(0, 300)}`));
  p.vis = (sel, o) => p.locator(sel, o).filter({ visible: true }); // the app keeps the page before in memory, hidden
  p.btn = (re) => p.vis("button, a, label", { hasText: re }).first();
  p.title = (re) => p.vis("h1", { hasText: re }).first();
  p.row = (re) => p.vis(".ios-row", { hasText: re }).first();
  p.job = (re) => p.vis("a.job-card", { hasText: re }).first();
  p.tab = (re) => p.vis("a.ios-tab", { hasText: re }).click();
  p.open = (path) => p.goto(SITE + path + (path.includes("?") ? "&" : "?") + "t=internal");
  p.shot = (n) => p.screenshot({ path: join(OUT, `${name}${n}.png`) });
  p.words = () => p.evaluate(() => [...document.querySelectorAll("main, .ios-dim")].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === "fixed").map((e) => e.innerText).join("\n").replace(/\n+/g, " / "));
  p.note = async () => noted(await p.evaluate(() => ({ uid: localStorage.getItem("ms_uid"), pid: localStorage.getItem("ms_pid") })));
  return p;
}

export async function signUp(p, name) {
  await p.vis("#beta-name").fill(name);
  await p.vis("#beta-email").fill(name.toLowerCase().replace(/[^a-z]/g, "") + "@example.com");
  await p.vis("form[data-beta-private] input[type=checkbox]").check();
  await p.vis("form[data-beta-private] button.ios-btn").click();
}

export async function driver(o = {}, name = "Sample Driver") {
  const D = await phone(o);
  await D.open("/driver");
  await signUp(D, name);
  await D.vis(".map-card .ios-btn").waitFor();
  await D.note();
  return D;
}

export async function photographer(o = {}, name = "Hamdan Sample") {
  const P = await phone(o);
  await P.open("/photographer");
  await signUp(P, name);
  await P.vis("[role=switch]").click();
  await P.vis("text=/Drivers can book you|يمكن للسائقين حجزك/").waitFor();
  await P.note();
  return P;
}

export async function fillCar(p, { colour = "White", model = "Patrol", plate = PLATE } = {}) {
  await p.vis("#car-colour").fill(colour);
  await p.vis("#car-model").fill(model);
  await typePlate(p, plate);
  await p.vis("form input[type=checkbox]").check();
}

/** Books through the screens. day = "Tomorrow", a button's text or YYYY-MM-DD; without it, today. time = the start of a half hour, "16:30", taken
 *  from the list under "Another time"; without it, now. Returns the booking's number. */
export async function book(D, { spot = "moreeb", day, time, car } = {}) {
  await D.open(`/book?spot=${spot}`);
  await D.vis(".book-form .ios-choice").first().waitFor();
  if (/^\d{4}-/.test(day ?? "")) await D.vis("input[type=date]").fill(day);
  else if (day) await D.vis("button.ios-choice", { hasText: day }).click();
  if (time) await D.vis(".ios-date select").selectOption(time);
  await D.vis(".ios-cta .ios-btn").click();
  const booked = D.vis(".steps");
  await Promise.race([D.vis("#car-colour").waitFor(), booked.waitFor()]);
  if (await D.vis("#car-colour").count()) {
    await fillCar(D, car);
    await D.vis("form button.ios-btn").click();
  }
  await booked.waitFor();
  return new URL(D.url()).searchParams.get("b");
}

/** Accepts the job of this car: it moves to Your jobs, as a card. */
export async function accept(P, car) {
  await P.row(car).locator("button").first().click();
  await P.job(car).waitFor();
}
/** Opens the card. The Jobs page has a file box of its own, for drone photos, so this waits until the job's page is really there. */
export async function openJob(P, car) {
  await P.job(car).click();
  await P.title(car).waitFor();
}

/** Sends photos from the page that is open: a job, or the drone photos on Jobs. */
export async function send(P, files) {
  await P.locator("main:visible input[type=file]").setInputFiles(files);
  await P.btn(/^Send \d|^أرسل/).click();
  await P.vis("text=/photos? sent|أُرسلت/").first().waitFor({ timeout: 180000 });
  return Date.now();
}

/** The server's own answer about a booking of this driver. */
export const bookingNow = (D, id) => D.evaluate(async (id) => (await (await fetch(`/api/bookings?uid=${localStorage.getItem("ms_uid")}&b=${id}`, { cache: "no-store" })).json()).booking, id);

/** Waits for the photo job to finish with this booking's photos. */
export async function processed(D, id, photos = 1, minutes = 6) {
  for (const until = Date.now() + minutes * 60e3; Date.now() < until; await sleep(2500)) {
    const b = await bookingNow(D, id);
    if (b && b.ready >= photos) return b; // held photos count as ready: they are shown as taken
  }
  throw new Error("the photo job did not finish in time");
}

/** Pays on the open payment sheet: Stripe's test card, or the demo button where the test keys are not set. */
export async function pay(D) {
  const demo = D.btn(/Confirm demo purchase/), sheet = D.vis(".ios-sheet");
  await Promise.race([demo.waitFor(), sheet.getByText("Test payment, no money moves.").waitFor()]);
  if (await demo.count()) await demo.click();
  else {
    const other = D.btn(/Pay with a test card instead/); // shown when the phone has Apple Pay or Google Pay
    await Promise.race([other.waitFor(), D.btn(/^Pay AED/).waitFor()]);
    if (await other.count()) await other.click();
    const f = D.frameLocator('iframe[title*="Secure payment input"]').first();
    await f.locator('input[name="number"]').fill("4242424242424242", { timeout: 30000 });
    await f.locator('input[name="expiry"]').fill("12 / 30");
    await f.locator('input[name="cvc"]').fill("123");
    if (await f.locator('input[name="postalCode"]').count()) await f.locator('input[name="postalCode"]').fill("12345");
    await D.shot("card-filled");
    await D.btn(/^Pay AED/).click();
  }
  await D.btn(/^Download photo$/).waitFor({ timeout: 60000 });
}
