// Plays the whole deck once with the network off, the way it runs in the hall: present.html and the right arrow key.
// Checks that only slide 4 (the video) moves on by itself, that it plays with sound to its end, that the QR code slide
// stays up, that every picture and the font load, and that nothing is asked from the internet.
// Usage: node scripts/deck-play-all.mjs [present.html] [outdir]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
const DECK = "file://" + resolve(process.argv[2] || "docs/deck/present.html"), OUT = process.argv[3] || "out"; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, offline: true })).newPage();
const net = [], bad = []; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
p.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) net.push(r.url()); }); p.on("requestfailed", (r) => { if (!/\.mp4$/.test(r.url())) bad.push("failed " + r.url()); }); p.on("pageerror", (e) => bad.push(e.message));
await p.goto(DECK); await p.waitForFunction(() => location.hash === "#present" && document.fonts.status === "loaded"); await sleep(800);
const st = () => p.evaluate(() => { const s = [...document.querySelectorAll(".slide")], i = s.findIndex((x) => x.style.visibility === "visible"), v = document.querySelector("video"); return { n: i + 1, of: s.length, title: (s[i].querySelector("h1, .big")?.innerText || "video").replace(/\s+/g, " "), broken: [...s[i].querySelectorAll("img")].filter((x) => !x.naturalWidth).length, t: v.currentTime, d: v.duration, muted: v.muted, paused: v.paused }; });
if (!(await p.evaluate(() => document.fonts.check("700 40px Archivo")))) bad.push("Archivo not loaded");
let s = await st(); const total = s.of, QR = await p.evaluate(() => [...document.querySelectorAll(".slide")].findIndex((x) => x.classList.contains("qr")) + 1);
while (true) {
  const from = s.n; await p.screenshot({ path: `${OUT}/play-${String(from).padStart(2, "0")}.png` });
  if (s.broken) bad.push(`slide ${from}: ${s.broken} broken pictures`);
  if (from === 4) {
    if (s.muted || s.paused) bad.push("the video is not playing with sound");
    const t0 = Date.now(); while ((await st()).n === 4 && Date.now() - t0 < 90000) await sleep(100);
    s = await st(); console.log(`4 video: played ${s.t.toFixed(1)} of ${s.d.toFixed(1)} s, then moved to slide ${s.n} by itself`); if (s.n !== 5 || s.t < s.d - 0.3) bad.push("the video did not play to its end"); continue;
  }
  const hold = from === QR ? 15000 : 3000; await sleep(hold); s = await st(); console.log(`${from} ${s.title}: stayed ${hold / 1000} s`); if (s.n !== from) bad.push(`slide ${from} moved by itself`);
  if (from === total) break; await p.keyboard.press("ArrowRight"); await sleep(500); s = await st(); if (s.n !== from + 1) bad.push(`press on slide ${from} went to ${s.n}`);
}
for (let i = 0; i < total - QR; i++) await p.keyboard.press("ArrowLeft"); s = await st(); console.log("back with the left arrow to:", s.n, s.title); if (s.n !== QR) bad.push("left arrow does not come back to the QR code");
if (net.length) bad.push("asked the internet: " + net[0]); console.log(bad.length ? "FAIL " + JSON.stringify(bad) : `PASS: ${total} slides, offline, no problems`); await b.close(); process.exit(bad.length ? 1 : 0);
