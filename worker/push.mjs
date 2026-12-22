// Overnight job, step 3 of 3: write the processed photos back and mark them ready (or held).
// Every ready photo gets a new full.jpg and a new watermarked preview.jpg, so its 24 hours start now.
// ready.json also keeps where the driver's number plate is (fractions of the photo), for "Hide my plate" on a shared copy.
import { del, put } from "@vercel/blob";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const WORK = process.env.WORK_DIR || "work";
const opts = { access: "private", addRandomSuffix: false, allowOverwrite: true, ttlDays: 2 };

async function watermarked(full) {
  const buf = await sharp(full).resize({ width: 1080, height: 1080, fit: "inside" }).toBuffer();
  const { width: W, height: H } = await sharp(buf).metadata();
  const f = Math.round(Math.max(W, H) / 22);
  const span = Math.hypot(W, H);
  let rows = "";
  for (let y = -span / 2; y < span / 2; y += f * 3.2)
    rows += `<text x="0" y="${y}" text-anchor="middle" dominant-baseline="middle">MOREEB SHOTS PREVIEW</text>`;
  const bh = Math.round(f * 1.6);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<g transform="translate(${W / 2} ${H / 2}) rotate(-25.714)" font-family="Helvetica, Arial, sans-serif" font-weight="800" font-size="${f}"
 fill="rgba(255,255,255,0.55)" stroke="rgba(0,0,0,0.35)" stroke-width="${Math.max(2, f / 14)}" paint-order="stroke">${rows}</g>
<rect x="0" y="${H - bh}" width="${W}" height="${bh}" fill="rgba(29,26,22,0.78)"/>
<text x="${W / 2}" y="${H - bh / 2}" text-anchor="middle" dominant-baseline="middle" font-family="Helvetica, Arial, sans-serif"
 font-weight="600" font-size="${Math.round(f * 0.55)}" fill="#fff">Buy this photo to remove the watermark</text></svg>`;
  return sharp(buf).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 72 }).toBuffer();
}

const results = JSON.parse(await readFile(`${WORK}/results.json`, "utf8"));
let ready = 0;
let held = 0;
const failures = [];
for (const r of results) {
  if (r.status === "discard" || r.status === "waiting") continue;
  const base = `img/${r.code}/${r.id}/${r.pid}/`;
  try {
    if (r.status === "ready") {
      const full = await sharp(await readFile(r.file || r.src)).jpeg({ quality: 86 }).toBuffer();
      await put(`${base}full.jpg`, full, { ...opts, contentType: "image/jpeg" });
      await put(`${base}preview.jpg`, await watermarked(full), { ...opts, contentType: "image/jpeg" });
      // The photographer's upload count. Kept without expiry, like the markers the app writes.
      if (r.filed)
        await put(`uploads/${r.code}/${r.id}__${r.pid}.json`, "{}", {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: "application/json",
        });
      await put(`${base}ready.json`, JSON.stringify({ readyAt: new Date().toISOString(), erased: r.erased, how: r.how, plates: r.plates ?? null }), {
        ...opts,
        contentType: "application/json",
      });
      ready++;
    } else if (r.status === "held") {
      await put(`${base}held.json`, JSON.stringify({ at: new Date().toISOString(), reason: r.how }), {
        ...opts,
        contentType: "application/json",
      });
      held++;
    }
  } catch (e) {
    console.log(`push: ${r.code} ${r.id} failed: ${e.message}`);
    failures.push({ code: r.code, id: r.id, message: e.message });
  }
}
// Drone shots: the original is deleted once it has been filed under every matching driver, or matched no one.
const done = [...new Set(results.filter((r) => r.unsorted && (r.status === "ready" || r.status === "discard")).map((r) => r.unsorted))];
if (done.length) await del(done);
console.log(`push: ${ready} ready, ${held} held, ${done.length} drone shots sorted and removed from the queue`);

// A short report for /admin (read into the beta timelines, then deleted). Codes and photo ids only, no plates.
const run = process.env.GITHUB_RUN_ID || "local";
const url = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${run}` : null;
const report = {
  run,
  url,
  at: new Date().toISOString(),
  results: results
    .filter((r) => r.status !== "waiting")
    .map((r) => ({ code: r.code, id: r.id ?? (r.unsorted ? r.unsorted.split("/")[2] : null), pid: r.pid, status: r.status, how: r.how ?? null, erased: r.erased ?? null, filed: !!r.filed, vehicles: r.vehicles ?? null, claude: r.claude ?? null })),
  failures,
};
await put(`jobs/${report.at.replace(/[:.]/g, "-")}-${run}.json`, JSON.stringify(report), {
  access: "private",
  addRandomSuffix: false,
  allowOverwrite: true,
  contentType: "application/json",
  ttlDays: 7,
});
