// A judge's first minute: a phone that has never opened the app scans the QR code (opens /driver/new) and gets a code.
// Counts taps and typed fields, and times it with a person's pace (a tap every 0.6 s, typing 8 letters a second).
// Usage: node scripts/judge-minute.mjs out <chromium|webkit> [3g]
import { typePlate } from "./plate-fields.mjs";
import { chromium, webkit, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev";
const [OUT = "out", engine = "webkit", net = ""] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const b = await (engine === "chromium" ? chromium : webkit).launch();
const c = await b.newContext({ ...devices["iPhone 15"] }); const p = await c.newPage();  // fresh, nothing stored: like Safari private mode
if (net === "3g") { if (engine !== "chromium") throw new Error("slow 3G needs chromium"); const s = await c.newCDPSession(p);
  await s.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 400 * 1024 / 8, uploadThroughput: 400 * 1024 / 8 }); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let taps = 0, fields = 0; const log = [];
const t0 = Date.now(); const at = () => +((Date.now() - t0) / 1000).toFixed(1);
const tap = async (l, what) => { await l.waitFor({ timeout: 60000 }); await sleep(600); await l.click(); taps++; log.push([at(), "tap", what]); };
const type = async (l, text, what) => { await tap(l, what); await l.pressSequentially(text, { delay: 125 }); fields++; };
await p.goto(BASE + "/driver/new?t=internal", { waitUntil: "load" }); log.push([at(), "page shown"]);
const firstScreen = at();
const lang = p.locator(".ios-alert button").filter({ hasText: "English" });
if (await lang.count()) await tap(lang, "English");
await type(p.locator("#beta-name"), "Demo Judge", "name");
await type(p.locator("#beta-email"), "demo.judge@example.com", "email");
await tap(p.locator("form[data-beta-private] input[type=checkbox]"), "privacy box");
await tap(p.locator("button:visible").filter({ hasText: "Continue" }).first(), "Continue");
await typePlate(p, "A 47");
await tap(p.locator("input[type=checkbox]:visible").last(), "consent box");
await tap(p.locator("button:visible").filter({ hasText: "Get my code" }).first(), "Get my code");
await p.locator("#colour").waitFor({ timeout: 60000 });
const code = (await p.locator("main:visible").innerText()).match(/MS-[A-Z0-9]{4}/)[0];
const r = { engine, net: net || "normal", firstScreenS: firstScreen, codeS: at(), code, taps, typedFields: fields, steps: log };
await p.screenshot({ path: `${OUT}/judge-${engine}-${net || "normal"}.png` });
console.log(JSON.stringify(r)); writeFileSync(`${OUT}/judge-${engine}-${net || "normal"}.json`, JSON.stringify(r, null, 1));
await b.close();
