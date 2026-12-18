// Renders docs/deck/deck.html to docs/deck.pdf (1920x1080 pages) and one PNG per slide.
// Run from the repo root: node docs/deck/render.mjs [png-dir]
// Needs puppeteer-core next to this script (npm i puppeteer-core) and Google Chrome.
import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
const SRC = resolve("docs/deck/deck.html"), PDF = resolve("docs/deck.pdf");
const PNG = process.argv[2] ? resolve(process.argv[2]) : resolve("docs/deck/png");
mkdirSync(PNG, { recursive: true });
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const b = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--force-color-profile=srgb"] });
const p = await b.newPage();
await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
await p.goto("file://" + SRC, { waitUntil: "networkidle0" });
await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
const n = await p.evaluate(() => document.querySelectorAll(".slide").length);
for (let i = 0; i < n; i++) {
  const el = (await p.$$(".slide"))[i];
  await el.screenshot({ path: `${PNG}/slide-${i + 1}.png` });
}
await p.pdf({ path: PDF, width: "1920px", height: "1080px", printBackground: true, preferCSSPageSize: true });
console.log("slides", n, "->", PDF, PNG);
await b.close();
