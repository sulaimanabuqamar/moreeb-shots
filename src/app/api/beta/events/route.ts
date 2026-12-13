import { clip, ensureSchema, scrub, sql, UID_RE } from "@/lib/db";
import { CODE_RE, PID_RE } from "@/lib/codes";
import { json } from "@/lib/store";

type In = { t?: string; screen?: string; name?: string; role?: string; d?: Record<string, unknown> };

const role = (r: unknown) => (r === "driver" || r === "photographer" ? r : null);
function when(t: unknown) {
  const ms = Date.parse(String(t));
  const now = Date.now();
  // Trust the phone's clock only within a day of ours.
  return Number.isFinite(ms) && Math.abs(ms - now) < 864e5 ? new Date(ms).toISOString() : new Date(now).toISOString();
}
function details(d: unknown) {
  if (!d || typeof d !== "object") return null;
  const s = JSON.stringify(d);
  return s.length > 4000 ? JSON.stringify({ truncated: true }) : s;
}

// Usage events from the app, sent in small batches (also with sendBeacon when the page closes).
// An event named "error" goes to the errors list with the last 10 actions before it.
export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > 200_000) return json({ error: "Too large." }, 413);
  let b: { uid?: string; sid?: string; internal?: boolean; v?: string; events?: In[] };
  try {
    b = JSON.parse(text);
  } catch {
    return json({ error: "Bad request." }, 400);
  }
  const uid = String(b?.uid ?? "");
  if (!UID_RE.test(uid) || !Array.isArray(b.events)) return json({ error: "Bad request." }, 400);
  const sid = clip(b.sid, 64);
  const internal = b.internal === true;
  const v = clip(b.v, 20);
  const evs = b.events.slice(0, 60);

  const rows: object[] = [];
  const errors: object[] = [];
  const links: [string, string][] = [];
  for (const e of evs) {
    const name = clip(e?.name, 40);
    if (!name) continue;
    const at = when(e.t);
    const screen = clip(e.screen, 80);
    if (name === "error") {
      const d = (e.d ?? {}) as Record<string, unknown>;
      errors.push({
        user_id: uid, session_id: sid, role: role(e.role), at, kind: clip(d.kind, 20) ?? "page",
        message: scrub(d.message, 1000), stack: scrub(d.stack, 3000), screen, device: clip(d.device, 120), app_version: v,
        recent: Array.isArray(d.recent) ? JSON.stringify(d.recent.slice(-10)) : null,
        details: details(d.extra), internal,
      });
      continue;
    }
    if (name === "code_created" && CODE_RE.test(String(e.d?.code))) links.push(["code", String(e.d?.code)]);
    if (name === "photographer_created" && PID_RE.test(String(e.d?.pid))) links.push(["pid", String(e.d?.pid)]);
    if (name === "photographer_signed_in" && PID_RE.test(String(e.d?.pid))) links.push(["pid", String(e.d?.pid)]);
    rows.push({ user_id: uid, session_id: sid, role: role(e.role), at, screen, name, details: details(e.d), internal, app_version: v });
  }
  await ensureSchema();
  if (rows.length)
    await sql.query(
      `insert into beta_events (user_id, session_id, role, at, screen, name, details, internal, app_version)
       select user_id, session_id, role, at, screen, name, details::jsonb, internal, app_version
       from json_to_recordset($1::json) as x(user_id text, session_id text, role text, at timestamptz, screen text,
         name text, details text, internal boolean, app_version text)`,
      [JSON.stringify(rows)],
    );
  if (errors.length)
    await sql.query(
      `insert into beta_errors (user_id, session_id, role, at, kind, message, stack, screen, device, app_version, recent, details, internal)
       select user_id, session_id, role, at, kind, message, stack, screen, device, app_version, recent::jsonb, details::jsonb, internal
       from json_to_recordset($1::json) as x(user_id text, session_id text, role text, at timestamptz, kind text, message text,
         stack text, screen text, device text, app_version text, recent text, details text, internal boolean)`,
      [JSON.stringify(errors)],
    );
  for (const [kind, value] of links)
    await sql.query(`insert into beta_links (kind, value, user_id) values ($1,$2,$3) on conflict do nothing`, [kind, value, uid]);
  const roles = [...new Set(evs.map((e) => role(e?.role)).filter(Boolean))] as string[];
  await sql.query(
    `update beta_users set last_active = greatest(last_active, now()), internal = internal or $2, app_version = coalesce($3, app_version),
       roles = (select array(select distinct unnest(roles || $4::text[])))
     where id = $1`,
    [uid, internal, v, roles],
  );
  return json({ ok: true });
}
