import sharp from "sharp";
import { ensureSchema, sql } from "@/lib/db";
import { hidePlates, platesFor } from "@/lib/plates";
import { listAll, readBytes, soldFor } from "@/lib/store";

// The image behind a share link: the bought photo, resized, without a watermark. Nothing else about the driver.
// With "Hide my plate" (the default) the driver's number plate is pixelated in this copy only.
const TOKEN_RE = /^[a-z0-9]{14}$/;

export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!TOKEN_RE.test(t)) return new Response("Bad request", { status: 400 });
  await ensureSchema();
  const s = ((await sql.query(`select code, photo, hide_plate from ms_shares where token = $1`, [t])) as { code: string; photo: string; hide_plate: boolean }[])[0];
  if (!s || !(await soldFor(s.code)).has(s.photo)) return new Response("Not found", { status: 404 });
  await sql.query(`update ms_shares set views = views + 1 where token = $1`, [t]).catch(() => {});
  const file = (await listAll(`img/${s.code}/${s.photo}/`)).find((b) => b.pathname.endsWith("/full.jpg"));
  let buf = file ? await readBytes(file.pathname) : null;
  if (!buf) return new Response("Not found", { status: 404 });
  if (s.hide_plate) buf = await hidePlates(buf, (await platesFor(s.code, s.photo)) ?? []);
  const out = await sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer();
  return new Response(new Uint8Array(out), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600" } });
}
