// Server only. A driver books a future climb (any day of the year, festival or not). Photographers on duty
// see the booked climbs and can accept one in advance; first tap wins. The plate is never part of a booking.
import { ensureSchema, sql } from "./db";
import { dubaiDay } from "./album";
import { spotOf } from "./spots";
import { workSpots } from "./workSpots";

type Row = Record<string, unknown>;
export const PARTS = ["Morning", "Afternoon", "Sunset"] as const;
export const MAX_DAYS_AHEAD = 180;
const clean = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const today = () => dubaiDay(new Date());

export async function createBooking(uid: string, date: unknown, part: unknown, colour: unknown, model: unknown, internal: boolean, spot?: unknown) {
  await ensureSchema();
  const d = String(date ?? "");
  if (!DATE_RE.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`))) return { error: "Pick a day." };
  const t = today();
  const last = dubaiDay(new Date(Date.now() + MAX_DAYS_AHEAD * 864e5));
  if (d <= t) return { error: "Pick a day from tomorrow on." };
  if (d > last) return { error: `Pick a day within the next ${MAX_DAYS_AHEAD} days.` };
  const p = PARTS.find((x) => x === part);
  if (!p) return { error: "Pick a time of day." };
  const c = clean(colour, 30), m = clean(model, 40);
  if (!c || !m) return { error: "Add the colour and the model of your car." };
  const open = (await sql.query(
    `select count(*)::int as n from ms_bookings where user_id = $1 and status <> 'cancelled' and climb_on >= $2::date`,
    [uid, t],
  )) as Row[];
  if (Number(open[0]?.n ?? 0) >= 3) return { error: "You already have 3 climbs booked. Cancel one to book another." };
  const r = (await sql.query(
    `insert into ms_bookings (user_id, climb_on, part, colour, model, internal, spot) values ($1, $2, $3, $4, $5, $6, $7)
     returning id, to_char(climb_on, 'YYYY-MM-DD') as "climbOn", part, colour, model, status, spot`,
    [uid, d, p, c, m, internal, spotOf(spot).id],
  )) as Row[];
  return { booking: r[0] };
}

/** A driver's coming climbs, nearest first. */
export async function bookingsOf(uid: string) {
  await ensureSchema();
  return (await sql.query(
    `select id, to_char(climb_on, 'YYYY-MM-DD') as "climbOn", part, colour, model, status, spot, accepted_name as "photographer"
     from ms_bookings where user_id = $1 and status <> 'cancelled' and climb_on >= $2::date order by climb_on, id`,
    [uid, today()],
  )) as Row[];
}

export async function cancelBooking(uid: string, id: unknown) {
  await ensureSchema();
  const r = (await sql.query(
    `update ms_bookings set status = 'cancelled' where id = $1 and user_id = $2 and status <> 'cancelled' returning id`,
    [Number(id) || 0, uid],
  )) as Row[];
  return r.length > 0;
}

/** For the photographer's screen: open booked climbs at the spots they work at (when on duty) and the ones they accepted. */
export async function bookingsForPhotographer(pid: string, onDuty: boolean, spots: string[]) {
  await ensureSchema();
  const t = today();
  const open = onDuty
    ? ((await sql.query(
        `select id, to_char(climb_on, 'YYYY-MM-DD') as "climbOn", part, colour, model, spot from ms_bookings
         where status = 'waiting' and climb_on >= $1::date and spot = any($2::text[]) order by climb_on, id limit 30`,
        [t, spots],
      )) as Row[])
    : [];
  const mine = (await sql.query(
    `select id, to_char(climb_on, 'YYYY-MM-DD') as "climbOn", part, colour, model, spot from ms_bookings
     where status = 'accepted' and accepted_pid = $1 and climb_on >= $2::date order by climb_on, id limit 30`,
    [pid, t],
  )) as Row[];
  return { open, mine };
}

/** First tap wins, as with requests from the car. */
export async function acceptBooking(id: unknown, pid: string) {
  await ensureSchema();
  const d = ((await sql.query(`select display_name, on_duty from ms_duty where pid = $1`, [pid])) as Row[])[0];
  if (!d?.on_duty) return { error: "Go on duty first." };
  const r = (await sql.query(
    `update ms_bookings set status = 'accepted', accepted_pid = $2, accepted_name = $3, accepted_at = now()
     where id = $1 and status = 'waiting' and climb_on >= $4::date and spot = any($5::text[]) returning id`,
    [Number(id) || 0, pid, d.display_name, today(), await workSpots(pid)],
  )) as Row[];
  return r.length ? { ok: true } : { taken: true };
}
