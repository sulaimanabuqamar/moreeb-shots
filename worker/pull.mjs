// Overnight job, step 1 of 3: find photos that are uploaded but not processed yet, download them.
// Writes work/manifest.json: one entry per claim code, with the driver's plate and the photos.
import { get, list } from "@vercel/blob";
import { mkdir, writeFile } from "node:fs/promises";

const WORK = process.env.WORK_DIR || "work";
const ONLY = process.env.ONLY_CODE || ""; // optional: process one claim code (for a demo run)
const IMG = /^img\/(MS-[A-Z0-9]{4})\/([a-z0-9]{10})\/(P-[A-Z0-9]{6})\/(full\.jpg|ready\.json|held\.json)$/;

async function listAll(prefix) {
  const out = [];
  let cursor;
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}

async function bytes(pathname) {
  const r = await get(pathname, { access: "private", useCache: false }).catch(() => null);
  if (!r || !r.stream) return null;
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}

const photos = new Map(); // key code/id/pid -> { code, id, pid, full, done }
for (const b of await listAll(ONLY ? `img/${ONLY}/` : "img/")) {
  const m = b.pathname.match(IMG);
  if (!m) continue;
  const [, code, id, pid, file] = m;
  const k = `${code}/${id}/${pid}`;
  const e = photos.get(k) ?? { code, id, pid, full: null, done: false };
  if (file === "full.jpg") e.full = b.pathname;
  else e.done = true;
  photos.set(k, e);
}

const byCode = new Map();
for (const p of photos.values()) {
  if (p.done || !p.full) continue;
  if (!byCode.has(p.code)) byCode.set(p.code, []);
  byCode.get(p.code).push(p);
}

const manifest = [];
for (const [code, list_] of byCode) {
  const rec = JSON.parse((await bytes(`codes/${code}.json`))?.toString("utf8") || "null");
  if (!rec) continue; // no consent record: never process
  await mkdir(`${WORK}/in/${code}`, { recursive: true });
  const items = [];
  for (const p of list_) {
    const buf = await bytes(p.full);
    if (!buf) continue;
    const file = `${WORK}/in/${code}/${p.id}__${p.pid}.jpg`;
    await writeFile(file, buf);
    items.push({ id: p.id, pid: p.pid, file });
  }
  const plate = JSON.parse((await bytes(`plates/${code}.json`))?.toString("utf8") || "{}").plate || "";
  manifest.push({ code, plate, removeOthers: rec.removeOthers !== false, photos: items });
}
// Drone shots: uploaded without a code, to be filed by plate. Needs today's plates (each deletes itself after 3 days).
const UNSORTED = /^unsorted\/(P-[A-Z0-9]{6})\/([a-z0-9]{10})\/full\.jpg$/;
const drone = [];
const plates = [];
if (!ONLY) {
  for (const b of await listAll("unsorted/")) {
    const m = b.pathname.match(UNSORTED);
    if (!m) continue;
    const buf = await bytes(b.pathname);
    if (!buf) continue;
    await mkdir(`${WORK}/drone`, { recursive: true });
    const file = `${WORK}/drone/${m[2]}__${m[1]}.jpg`;
    await writeFile(file, buf);
    drone.push({ path: b.pathname, id: m[2], pid: m[1], file });
  }
  if (drone.length) {
    for (const b of await listAll("plates/")) {
      const code = b.pathname.slice(7, -5);
      const p = JSON.parse((await bytes(b.pathname))?.toString("utf8") || "{}").plate;
      const rec = JSON.parse((await bytes(`codes/${code}.json`))?.toString("utf8") || "null");
      if (p && rec) plates.push({ code, plate: p, removeOthers: rec.removeOthers !== false });
    }
  }
}
await mkdir(WORK, { recursive: true });
await writeFile(`${WORK}/manifest.json`, JSON.stringify(manifest, null, 2));
await writeFile(`${WORK}/drone.json`, JSON.stringify({ photos: drone, plates }, null, 2));
console.log(
  `pull: ${manifest.length} codes, ${manifest.reduce((n, c) => n + c.photos.length, 0)} photos waiting; ` +
    `${drone.length} drone shots to sort against ${plates.length} plates`,
);
