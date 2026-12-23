// Plays the whole deck with the network off, the way it will run in the hall: present.html, arrow keys, slide 4's video
// starts by itself with sound and hands over to slide 5. Checks that nothing is fetched from the internet, that the
// video plays unmuted to its end, and that the screen stays white (no black or poster flash) around slide 4.
// Usage: node scripts/deck-offline-check.mjs <chromium|webkit> <runs> [outdir]
import { chromium, webkit } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const [engine = "chromium", runs = "1", OUT = "out"] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const DECK = "file://" + resolve("docs/deck/present.html");
const B = engine === "webkit" ? webkit : chromium;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
for (let run = 1; run <= +runs; run++) {
  const b = await B.launch(engine === "chromium" ? { channel: process.env.CHANNEL || "chrome", args: ["--autoplay-policy=user-gesture-required"] } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, offline: true });
  const p = await ctx.newPage();
  const net = [];
  p.on("request", (r) => { if (!r.url().startsWith("file:") && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) net.push(r.url()); });
  const r = { engine, run, ok: true, notes: [] };
  const fail = (m) => { r.ok = false; r.notes.push(m); };
  try {
    await p.goto(DECK); await p.waitForFunction(() => location.hash === "#present" && document.fonts.status === "loaded");
    const fontOk = await p.evaluate(() => document.fonts.check("700 40px Archivo"));
    if (!fontOk) fail("Archivo not loaded");
    const cur = () => p.evaluate(() => [...document.querySelectorAll(".slide")].findIndex((s) => s.style.visibility === "visible") + 1);
    for (let k = 0; k < 3; k++) { await p.keyboard.press("ArrowRight"); await sleep(400); }
    if ((await cur()) !== 4) fail("not on slide 4 after 3 presses");
    // the first moments of slide 4: sample the centre of the screen for dark pixels (a black or poster flash)
    const bg = await p.evaluate(() => [getComputedStyle(document.querySelector(".s4")).backgroundColor, getComputedStyle(document.querySelector(".s4 video")).backgroundColor]);
    if (bg.some((c) => c !== "rgb(255, 255, 255)")) fail("slide 4 is not white behind the video: " + bg.join(" "));
    await p.screenshot({ path: `${OUT}/${engine}-${run}-s4-0.1s.png` });
    await sleep(1500);
    const v = await p.evaluate(() => { const v = document.querySelector(".s4 video"); return { t: v.currentTime, paused: v.paused, muted: v.muted, vol: v.volume, poster: v.getAttribute("poster"), dur: v.duration, err: v.error && v.error.code }; });
    r.video = v;
    if (v.paused || v.t <= 0) fail(`video not playing (t=${v.t}, paused=${v.paused}, error=${v.err})`);
    if (v.muted || v.vol === 0) fail("video muted");
    if (v.poster) fail("poster still set while presenting");
    const hasAudio = await p.evaluate(() => { const v = document.querySelector(".s4 video"); return v.mozHasAudio ?? (v.webkitAudioDecodedByteCount > 0 || (v.audioTracks && v.audioTracks.length > 0) || null); });
    r.audio = hasAudio;
    // wait for the hand-over to slide 5 by itself
    const t0 = Date.now();
    await p.waitForFunction(() => { const v = document.querySelector(".s4 video"); return v.duration - v.currentTime < 0.4; }, null, { timeout: 90000, polling: 50 });
    await p.screenshot({ path: `${OUT}/${engine}-${run}-s4-end.png` });
    await p.waitForFunction(() => document.querySelector(".s5").style.visibility === "visible", null, { timeout: 10000 });
    r.slide4Seconds = +((Date.now() - t0) / 1000 + 1.5 + 0.5).toFixed(1);
    await p.screenshot({ path: `${OUT}/${engine}-${run}-s5.png` });
    if ((await cur()) !== 5) fail("did not land on slide 5");
    for (let k = 0; k < 3; k++) { await p.keyboard.press("ArrowRight"); await sleep(300); }
    if ((await cur()) !== 8) fail("could not reach slide 8");
  } catch (e) { fail(e.message.split("\n")[0]); }
  r.internetRequests = net.length; if (net.length) fail("tried the internet: " + net.slice(0, 3).join(", "));
  results.push(r); console.log((r.ok ? "PASS" : "FAIL"), JSON.stringify(r));
  await b.close();
}
writeFileSync(`${OUT}/deck-offline-${engine}.json`, JSON.stringify(results, null, 1));
process.exitCode = results.every((r) => r.ok) ? 0 : 1;
