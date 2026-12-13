import { clip, ensureSchema, sql, UID_RE } from "@/lib/db";
import { json } from "@/lib/store";
import { parseUA } from "@/lib/ua";

const BETA_CONSENT_VERSION = "beta-1";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Sign-up before first use. Name and email are kept only here, never shown in the app.
// Country and region come from Vercel's geo headers; the IP address is never read or stored.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const uid = String(b?.uid ?? "");
  const role = b?.role === "photographer" ? "photographer" : b?.role === "driver" ? "driver" : "";
  const name = String(b?.name ?? "").replace(/\s+/g, " ").trim();
  const email = String(b?.email ?? "").trim().toLowerCase();
  if (!UID_RE.test(uid) || !role) return json({ error: "Bad request." }, 400);
  if (name.length < 2 || name.length > 80) return json({ error: "Enter your name." }, 400);
  if (!EMAIL_RE.test(email) || email.length > 120) return json({ error: "Enter a valid email address." }, 400);
  if (b?.consent !== true) return json({ error: "Please tick the box to continue." }, 400);

  const h = req.headers;
  const country = clip(h.get("x-vercel-ip-country"), 8);
  const region = clip(h.get("x-vercel-ip-country-region"), 8);
  const d = parseUA(h.get("user-agent") ?? "", Number(b?.touch) || 0);
  await ensureSchema();
  await sql.query(
    `insert into beta_users (id, name, email, roles, signup_role, consent_version, internal, country, region,
       device_type, os, os_version, browser, browser_version, app_version, first_seen)
     values ($1,$2,$3,array[$4]::text[],$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14, coalesce((select min(at) from beta_events where user_id = $1), now()))
     on conflict (id) do update set name = excluded.name, email = excluded.email,
       roles = case when $4 = any(beta_users.roles) then beta_users.roles else array_append(beta_users.roles, $4) end,
       internal = beta_users.internal or excluded.internal, last_active = now()`,
    [uid, name, email, role, BETA_CONSENT_VERSION, b?.internal === true, country, region,
     d.deviceType, d.os, d.osVersion, d.browser, d.browserVersion, clip(b?.v, 20)],
  );
  await sql.query(
    `insert into beta_events (user_id, session_id, role, at, screen, name, details, internal, app_version)
     values ($1,$2,$3,now(),$4,'signed_up',$5,$6,$7)`,
    [uid, clip(b?.sid, 64), role, clip(b?.screen, 80), JSON.stringify({ consentVersion: BETA_CONSENT_VERSION }), b?.internal === true, clip(b?.v, 20)],
  );
  return json({ ok: true });
}
