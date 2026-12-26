import { CODE_RE, PHOTO_ID_RE, newPhotoId } from "@/lib/codes";
import { UID_RE, ensureSchema, sql } from "@/lib/db";
import { platesFor } from "@/lib/plates";
import { json, photosFor, soldFor } from "@/lib/store";
import { spotOfCode } from "@/lib/workSpots";

// A share link for one bought photo: /s/<token>. The link and the page carry no code, plate or name.
// GET  ?code&id                      was the driver's plate found in this photo (for the "Hide my plate" switch)
// POST { uid, code, id, hidePlate }  the link; hidePlate blurs the plate in the shared copy only
async function check(code: string, id: string) {
  if (!CODE_RE.test(code) || !PHOTO_ID_RE.test(id)) return json({ error: "Bad request." }, 400);
  if (!(await soldFor(code)).has(id)) return json({ error: "Buy this photo first." }, 402);
  // A photo where nothing was erased still shows other people's cars and plates: the driver keeps it, but it gets no public link.
  const p = (await photosFor(code)).find((x) => x.id === id);
  if (p?.held && !p.ready) return json({ error: "This photo can't be shared with a link." }, 409);
  return null;
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const code = sp.get("code") ?? "", id = sp.get("id") ?? "";
  const bad = await check(code, id);
  if (bad) return bad;
  const plates = await platesFor(code, id);
  return json({ plateFound: !!plates?.length });
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const code = String(b?.code ?? ""), id = String(b?.id ?? "");
  const bad = await check(code, id);
  if (bad) return bad;
  // Only blur when there is a plate to blur; otherwise the copy is the photo as bought.
  const hide = b?.hidePlate !== false && !!(await platesFor(code, id))?.length;
  await ensureSchema();
  const uid = UID_RE.test(String(b?.uid ?? "")) ? String(b.uid) : null;
  const had = (await sql.query(`select token from ms_shares where code = $1 and photo = $2 and hide_plate = $3 limit 1`, [code, id, hide])) as { token: string }[];
  let token = had[0]?.token;
  if (!token) {
    token = newPhotoId() + newPhotoId().slice(0, 4);
    await sql.query(`insert into ms_shares (token, code, photo, user_id, hide_plate) values ($1, $2, $3, $4, $5)`, [token, code, id, uid, hide]);
  }
  return json({ token, hidePlate: hide, spot: await spotOfCode(code), url: `${new URL(req.url).origin}/s/${token}` });
}
