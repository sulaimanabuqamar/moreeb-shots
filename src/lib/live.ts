// Server only. A driver's live location, shared for one booking for 15 minutes, 30 minutes or an hour, as in WhatsApp.
// Only the latest point is kept. It is deleted when the driver stops, when the time is up, when the booking is cancelled and when
// every photographer has sent their photos. Only photographers who accepted that booking can read it (see jobOf).
import { ensureSchema, sql } from "./db";

type Row = Record<string, unknown>;
export const LIVE_MINUTES = [15, 30, 60];
export type Point = { lat: number; lon: number; acc: number | null };
export type Where = Point & { at: string; until: string };

function point(p: { lat?: unknown; lon?: unknown; acc?: unknown }): Point | null {
  const lat = Number(p?.lat), lon = Number(p?.lon), acc = Number(p?.acc);
  if (typeof p?.lat !== "number" || typeof p?.lon !== "number" || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
  return { lat, lon, acc: Number.isFinite(acc) && acc >= 0 ? Math.min(Math.round(acc), 100000) : null };
}

/** The driver starts sharing, or picks a new time. Only for their own booking, and only on its day. */
export async function startLive(uid: string, id: unknown, minutes: unknown, at: object) {
  const p = point(at);
  if (!p || !LIVE_MINUTES.includes(Number(minutes))) return { error: "Bad request." };
  await ensureSchema();
  const r = (await sql.query(
    `insert into ms_live (code, until, lat, lon, acc)
     select b.code, now() + make_interval(mins => $3::int), $4, $5, $6 from ms_bookings b where b.id = $1 and b.user_id = $2 and b.status = 'live' and b.code is not null
     on conflict (code) do update set until = excluded.until, lat = excluded.lat, lon = excluded.lon, acc = excluded.acc, at = now() returning until`,
    [Number(id) || 0, uid, Number(minutes), p.lat, p.lon, p.acc],
  )) as Row[];
  return r.length ? { until: new Date(r[0].until as string).toISOString() } : { error: "This booking is no longer open." };
}

/** The car has moved, or is still there. ended = the time is up or the booking was cancelled, so the phone stops too. */
export async function moveLive(uid: string, id: unknown, at: object): Promise<{ until: string } | { ended: true }> {
  const p = point(at);
  if (!p) return { ended: true };
  await ensureSchema();
  const r = (await sql.query(
    `update ms_live l set lat = $3, lon = $4, acc = $5, at = now() from ms_bookings b
     where b.id = $1 and b.user_id = $2 and l.code = b.code and l.until > now() returning l.until`,
    [Number(id) || 0, uid, p.lat, p.lon, p.acc],
  )) as Row[];
  return r.length ? { until: new Date(r[0].until as string).toISOString() } : { ended: true };
}

export async function stopLive(uid: string, id: unknown) {
  await ensureSchema();
  await sql.query(`delete from ms_live l using ms_bookings b where b.id = $1 and b.user_id = $2 and l.code = b.code`, [Number(id) || 0, uid]);
  return { ok: true };
}

/** Where the car of this code is, while its driver shares it. */
export async function whereIs(code: string): Promise<Where | null> {
  const r = ((await sql.query(`select lat, lon, acc, at, until from ms_live where code = $1 and until > now()`, [code])) as Row[])[0];
  return r ? { lat: Number(r.lat), lon: Number(r.lon), acc: r.acc === null ? null : Number(r.acc), at: new Date(r.at as string).toISOString(), until: new Date(r.until as string).toISOString() } : null;
}

export const endLive = (code: string) => sql.query(`delete from ms_live where code = $1`, [code]);
/** Points whose time is up. They are never shown; this removes them. */
export const clearLive = () => sql.query(`delete from ms_live where until <= now()`);
