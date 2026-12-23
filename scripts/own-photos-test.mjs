// Runs a set of photos through the live app, one driver per photo, as a team test (?t=internal, made-up plates, example.com emails):
// each driver types their plate, colour and model, asks for a photographer; the photographer accepts and uploads that driver's one photo.
// Usage: node scripts/own-photos-test.mjs <cases.json> <photo folder> <out.json>     cases: [{ id, plate, colour, model }], photos: <id>.jpg
import { webkit, devices } from "playwright";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { typePlate } from "./plate-fields.mjs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev", [, , CASES, DIR, OUT] = process.argv;
const cases = JSON.parse(readFileSync(CASES, "utf8")), done = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
const b = await webkit.launch(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mk = async () => { const c = await b.newContext({ ...devices["iPhone 15"], locale: "en-US" }); await c.addInitScript(() => { try { localStorage.setItem("ms_lang", "en"); } catch {} }); return c.newPage(); };
const btn = (p, t) => p.locator("button:visible, a:visible").filter({ hasText: t }).first();
const signup = async (p, path, name, email) => { await p.goto(BASE + path + "?t=internal", { waitUntil: "networkidle" }); await p.fill("#beta-name", name); await p.fill("#beta-email", email); await p.locator("form[data-beta-private] input[type=checkbox]").check(); await btn(p, "Continue").click(); };
const P = await mk();
await signup(P, "/photographer/new", "Demo Photographer", "demo.photographer@example.com"); await btn(P, "Get a photographer code").click(); await btn(P, "Start shooting").waitFor({ timeout: 60000 }); await btn(P, "Start shooting").click();
await P.fill("#duty-name", "Saeed"); await P.locator("[role=switch]:visible").first().click(); await P.getByText("You are on duty").filter({ visible: true }).waitFor();
for (const c of cases) {
  if (done[c.id]) continue;
  const D = await mk();
  try {
    await signup(D, "/driver/new", "Demo Driver", "demo.driver@example.com"); await typePlate(D, c.plate); await D.locator("input[type=checkbox]:visible").last().check(); await btn(D, "Get my code").click(); await D.locator("#colour:visible").waitFor();
    const code = (await D.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0];
    await D.fill("#colour:visible", c.colour); await D.fill("#model:visible", c.model); await btn(D, "Request a photographer").click(); await D.getByText("Waiting for a photographer").filter({ visible: true }).first().waitFor();
    await P.goto(BASE + "/photographer", { waitUntil: "networkidle" });
    await P.locator(".ios-row:visible").filter({ hasText: code }).locator("button").click({ timeout: 30000 }); await sleep(1500);
    await P.goto(`${BASE}/photographer/upload?code=${code}`, { waitUntil: "networkidle" }); await P.locator("main:visible input[type=file]").setInputFiles(`${DIR}/${c.id}.jpg`);
    await P.waitForFunction(() => [...document.querySelectorAll("button")].some((e) => e.offsetParent && /^Upload 1 photo/.test(e.textContent.trim()) && !e.disabled), null, { timeout: 90000 });
    await btn(P, /^Upload 1 photo/).click(); await P.waitForFunction((k) => new RegExp("1 photo sent to").test(document.body.innerText) && document.body.innerText.includes(k), code, { timeout: 120000 });
    done[c.id] = { code, at: Date.now() }; writeFileSync(OUT, JSON.stringify(done)); console.log(c.id, code);
  } catch (e) { console.log("FAIL", c.id, String(e.message).split("\n")[0].slice(0, 140)); await P.screenshot({ path: `/tmp/own-fail-${c.id}.png` }).catch(() => {}); }
  await D.context().close();
}
const w = await mk(); const t0 = Date.now(); let left = Object.entries(done);
await w.goto(BASE + "/?t=internal");
while (left.length && Date.now() - t0 < 25 * 60000) {
  for (const [id, d] of left) { const g = await w.evaluate(async (k) => (await fetch("/api/gallery?code=" + k, { cache: "no-store" })).json(), d.code).catch(() => ({ waiting: 1 })); if (!g.waiting && (g.photos.length || g.held)) { d.shown = g.photos.length; d.held = g.held; d.photo = g.photos[0]?.id; writeFileSync(OUT, JSON.stringify(done)); console.log(id, d.code, d.shown ? "shown" : "held"); } }
  left = Object.entries(done).filter(([, d]) => d.shown === undefined); if (left.length) await sleep(5000);
}
console.log("RUN DONE", Object.keys(done).length, "photos,", Object.values(done).filter((d) => d.shown).length, "shown,", Object.values(done).filter((d) => d.held).length, "held"); await b.close();
