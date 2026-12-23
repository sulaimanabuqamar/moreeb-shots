import { CODE_RE, PHOTO_ID_RE } from "@/lib/codes";
import { UID_RE, ensureSchema, sql } from "@/lib/db";
import { albumOf, giveConsent, leaveAlbum, removeFromAlbum } from "@/lib/album";
import { bookingsOf } from "@/lib/bookings";
import { json } from "@/lib/store";
import { collected } from "@/lib/workSpots";

// The driver's album (bought photos across visits, with each climb's date) and their booked climbs.
// GET  ?uid=…                                   album + coming climbs
// POST { action: "consent", uid, codes }       keep an album (adds everything already bought)
// POST { action: "remove", uid, code, id }     take one photo out (back to the 7-day rule)
// POST { action: "leave", uid }                stop keeping an album
async function signedUp(uid: string) {
  if (!UID_RE.test(uid)) return false;
  await ensureSchema();
  return ((await sql.query(`select 1 from beta_users where id = $1`, [uid])) as unknown[]).length > 0;
}

export async function GET(req: Request) {
  const uid = new URL(req.url).searchParams.get("uid") ?? "";
  if (!(await signedUp(uid))) return json({ error: "Sign up first." }, 401);
  const [album, bookings, spots] = await Promise.all([albumOf(uid), bookingsOf(uid), collected(uid)]);
  return json({ ...album, bookings, spots });
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const uid = String(b?.uid ?? "");
  if (!(await signedUp(uid))) return json({ error: "Sign up first." }, 401);
  const action = String(b?.action ?? "");
  if (action === "consent") {
    const codes = Array.isArray(b?.codes) ? b.codes.map(String).filter((c: string) => CODE_RE.test(c)).slice(0, 10) : [];
    return json({ ok: true, added: await giveConsent(uid, codes) });
  }
  if (action === "remove") {
    const code = String(b?.code ?? ""), id = String(b?.id ?? "");
    if (!CODE_RE.test(code) || !PHOTO_ID_RE.test(id)) return json({ error: "Bad request." }, 400);
    return json({ ok: await removeFromAlbum(uid, code, id) });
  }
  if (action === "leave") return json({ ok: true, removed: await leaveAlbum(uid) });
  return json({ error: "Unknown action." }, 400);
}
