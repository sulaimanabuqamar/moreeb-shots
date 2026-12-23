// Arabic screens without touching the live site: builds the arabic branch on the runner, starts it locally (no database or
// photo-store keys, so only pages that need no data render fully), and takes iPhone screenshots in Arabic and English.
// Usage (GitHub runner): node scripts/ar-static-shots.mjs out
import { execSync, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, devices } from "playwright";
const OUT = process.argv[2] || "out"; mkdirSync(OUT, { recursive: true });
const sh = (c) => execSync(c, { stdio: "inherit" });
sh("git fetch --depth=1 origin arabic && git checkout -q FETCH_HEAD && git log --oneline -1");
sh("npm ci --no-audit --no-fund");
sh("npx next build");
const srv = spawn("npx", ["next", "start", "-p", "3100"], { stdio: "inherit" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { if ((await fetch("http://localhost:3100/")).status) break; } catch {} await sleep(1000); }
const b = await chromium.launch();
const pages = ["/", "/privacy", "/demo", "/driver/new", "/photographer/new", "/book"];
const res = [];
for (const lang of ["ar", "en"]) {
  const c = await b.newContext({ ...devices["iPhone 15"] });
  await c.addInitScript((l) => { try { localStorage.setItem("ms_lang", l); } catch {} }, lang);
  const p = await c.newPage();
  for (const path of pages) {
    try {
      await p.goto("http://localhost:3100" + path, { waitUntil: "networkidle", timeout: 30000 }); await sleep(600);
      const info = await p.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang,
        arabicChars: (document.body.innerText.match(/[\u0600-\u06FF]/g) || []).length,
        latinWords: (document.body.innerText.match(/\b[A-Za-z]{4,}\b/g) || []).filter((w) => !/^(Moreeb|Shots|Liwa|Claude|Anthropic|Stripe|LaMa|Dhafra|Cruiser|Land|AED)$/.test(w)).slice(0, 15),
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 }));
      res.push({ lang, path, ...info });
      await p.screenshot({ path: `${OUT}/${lang}${path.replace(/\//g, "_") || "_home"}.png`, fullPage: true });
    } catch (e) { res.push({ lang, path, error: String(e).slice(0, 160) }); }
  }
  await c.close();
}
// first open with no language saved: the picker shows
const c = await b.newContext({ ...devices["iPhone 15"] }); const p = await c.newPage();
await p.goto("http://localhost:3100/", { waitUntil: "networkidle" }); await sleep(800);
res.push({ firstOpenPicker: await p.locator(".ios-alert button").allInnerTexts() });
await p.screenshot({ path: `${OUT}/first-open.png` });
for (const r of res) console.log(JSON.stringify(r));
writeFileSync(`${OUT}/ar-static.json`, JSON.stringify(res, null, 1));
await b.close(); srv.kill();
