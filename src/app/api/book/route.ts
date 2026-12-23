import { UID_RE, ensureSchema, sql } from "@/lib/db";
import { bookingsOf, cancelBooking, createBooking } from "@/lib/bookings";
import { json } from "@/lib/store";

// Book a future climb. Works on any day of the year, not only during the festival.
// GET  ?uid=…                                                        coming climbs
// POST { action: "create", uid, date, part, colour, model, spot, internal }
// POST { action: "cancel", uid, id }
async function signedUp(uid: string) {
  if (!UID_RE.test(uid)) return false;
  await ensureSchema();
  return ((await sql.query(`select 1 from beta_users where id = $1`, [uid])) as unknown[]).length > 0;
}

export async function GET(req: Request) {
  const uid = new URL(req.url).searchParams.get("uid") ?? "";
  if (!(await signedUp(uid))) return json({ error: "Sign up first." }, 401);
  return json({ bookings: await bookingsOf(uid) });
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const uid = String(b?.uid ?? "");
  if (!(await signedUp(uid))) return json({ error: "Sign up first." }, 401);
  if (b?.action === "create") {
    const r = await createBooking(uid, b?.date, b?.part, b?.colour, b?.model, b?.internal === true, b?.spot);
    return json(r, "error" in r ? 400 : 200);
  }
  if (b?.action === "cancel") return json({ ok: await cancelBooking(uid, b?.id) });
  return json({ error: "Unknown action." }, 400);
}
