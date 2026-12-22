import { clip, ensureSchema, scrub, sql, UID_RE } from "@/lib/db";
import { json } from "@/lib/store";
import { WHO } from "@/lib/who";

// The feedback screen (rating + two questions) and "Report a problem".
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const uid = String(b?.uid ?? "");
  if (!UID_RE.test(uid)) return json({ error: "Bad request." }, 400);
  const kind = b?.kind === "problem" ? "problem" : "feedback";
  const rating = Number.isInteger(b?.rating) && b.rating >= 1 && b.rating <= 5 ? b.rating : null;
  const wentWrong = clip(String(b?.wentWrong ?? "").trim(), 2000) || null;
  const wouldAdd = clip(String(b?.wouldAdd ?? "").trim(), 2000) || null;
  const who = WHO.includes(b?.who) ? String(b.who) : null;
  const fromDhafra = typeof b?.fromDhafra === "boolean" ? b.fromDhafra : null;
  const comeBack = ["yes", "maybe", "no"].includes(b?.comeBack) ? String(b.comeBack) : null;
  if (kind === "problem" && !wentWrong) return json({ error: "Tell us what went wrong." }, 400);
  if (kind === "feedback" && !rating && !wentWrong && !wouldAdd && !who && fromDhafra === null && !comeBack) return json({ error: "Pick a rating or write something." }, 400);
  const r = b?.role === "driver" || b?.role === "photographer" ? b.role : null;
  await ensureSchema();
  await sql.query(
    `insert into beta_feedback (user_id, role, kind, rating, went_wrong, would_add, screen, recent, internal, app_version, who, from_dhafra, come_back)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [uid, r, kind, rating, wentWrong, wouldAdd, clip(b?.screen, 80),
     Array.isArray(b?.recent) ? JSON.stringify(b.recent.slice(-10).map((x: unknown) => scrub(JSON.stringify(x), 300))) : null,
     b?.internal === true, clip(b?.v, 20), who, fromDhafra, comeBack],
  );
  return json({ ok: true });
}
