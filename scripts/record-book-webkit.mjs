// Films the last app screen of the slide 4 video on the live site: a driver books his next climb (day, time, one button).
// Usage: node scripts/record-book-webkit.mjs <out folder>
import { createRequire } from "node:module"; import { mkdirSync, writeFileSync } from "node:fs";
const { webkit, devices } = createRequire(import.meta.url)("playwright");
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", OUT = process.argv[2] || "/tmp/ms_book"; mkdirSync(`${OUT}/book`, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const b = await webkit.launch(); const c = await b.newContext({ ...devices["iPhone 15"], locale: "en-US", colorScheme: "light" });
await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} }); const D = await c.newPage();
await D.goto(BASE + "/?t=internal", { waitUntil: "networkidle" }); await D.goto(BASE + "/driver/new", { waitUntil: "networkidle" });
await D.locator("form[data-beta-private] input").nth(0).fill("Demo Driver"); await D.locator("form[data-beta-private] input[type=email]").fill("demo.driver@example.com");
await D.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(D, "Continue").click(); await D.locator("#plate-number").waitFor({ timeout: 30000 });
await D.goto(BASE + "/book", { waitUntil: "networkidle" }); await D.locator("button[aria-pressed]:visible").first().waitFor();
await D.fill("#b-colour", "White"); await D.fill("#b-model", "Nissan Patrol"); await D.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); }); await sleep(600);
const list = []; let n = 0, on = true;
const loop = (async () => { while (on) { const t = Date.now() / 1000; try { const buf = await D.screenshot({ type: "jpeg", quality: 88, scale: "device", timeout: 5000 }); const file = `${String(n++).padStart(5, "0")}.jpg`; writeFileSync(`${OUT}/book/${file}`, buf); list.push({ file, t }); } catch { await sleep(50); } } })();
const marks = []; const mark = (beat) => { marks.push({ who: "B", beat, epoch: Date.now() / 1000 }); console.log(beat); };
mark("book start"); await sleep(900); mark("tap day"); await D.locator("button[aria-pressed]:visible").nth(2).click();
await sleep(900); mark("tap time"); await btn(D, "Sunset").click(); await sleep(900);
await D.evaluate(async () => { const y1 = document.documentElement.scrollHeight - innerHeight, to = Math.min(190, y1), t0 = performance.now(); await new Promise((r) => { const f = (t) => { const k = Math.min(1, (t - t0) / 700), e = k * k * (3 - 2 * k); scrollTo(0, to * e); k < 1 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); }); });
await sleep(1100); mark("tap book"); await btn(D, /^Book (Sat|Sun)/).click(); await D.getByText("Waiting for a photographer").filter({ visible: true }).first().waitFor({ timeout: 30000 }); mark("booked"); await sleep(2500);
on = false; await loop; writeFileSync(`${OUT}/book/frames.json`, JSON.stringify(list)); writeFileSync(`${OUT}/marks.json`, JSON.stringify({ marks }, null, 1)); await b.close(); console.log("done");
