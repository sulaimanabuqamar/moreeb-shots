import { CODE_RE, PHOTO_ID_RE, newPhotoId } from "@/lib/codes";
import { UID_RE, ensureSchema, sql } from "@/lib/db";
import { json, soldFor } from "@/lib/store";

// A share link for one bought photo: /s/<token>. The link and the page carry no code, plate or name.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const code = String(b?.code ?? ""), id = String(b?.id ?? "");
  if (!CODE_RE.test(code) || !PHOTO_ID_RE.test(id)) return json({ error: "Bad request." }, 400);
  if (!(await soldFor(code)).has(id)) return json({ error: "Buy this photo first." }, 402);
  await ensureSchema();
  const uid = UID_RE.test(String(b?.uid ?? "")) ? String(b.uid) : null;
  const had = (await sql.query(`select token from ms_shares where code = $1 and photo = $2 limit 1`, [code, id])) as { token: string }[];
  let token = had[0]?.token;
  if (!token) {
    token = newPhotoId() + newPhotoId().slice(0, 4);
    await sql.query(`insert into ms_shares (token, code, photo, user_id) values ($1, $2, $3, $4)`, [token, code, id, uid]);
  }
  return json({ token, url: `${new URL(req.url).origin}/s/${token}` });
}
