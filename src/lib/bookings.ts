// Server only. A booking is one visit: now, or in a half-hour slot today or on another day. It has a code (MS-XXXX) that is made
// silently and never shown: the agreement, the photos, the sales and /admin hang on it.
//   before its day   status waiting or accepted, here in ms_bookings. The erase job can't see its plate yet.
//   on its day       status live: the job is a row in ms_requests, where photos are counted too.
// The photographers who accepted it are in ms_takers (see jobs.ts).
// Nobody has to do anything on the day: whichever screen or upload comes first moves the bookings whose day has come (goLive).
import { ensureSchema, sql } from "./db";
import { canCancel, stateOf, type Facts, type State } from "./bookingState";
import { CODE_RE } from "./codes";
import { cleanPlate, keepPlate, recordConsent, showPlateToJob, withdraw } from "./consent";
import { SLOT_MIN, addDays, clockNow, dubaiToday, partOfDay, slotsLeft } from "./days";
import { galleryOf } from "./gallery";
import { endLive } from "./live";
import { spotOf, type SpotId } from "./spots";
import { readJson } from "./store";

type Row = Record<string, unknown>;
export const MAX_DAYS_AHEAD = 180;
export const MAX_OPEN = 10;
const clean = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ms = (v: unknown) => (v ? new Date(v as string).getTime() : null);

export type Car = { colour?: unknown; model?: unknown; plate?: unknown; removeOthers?: unknown; consent?: unknown; agreedAt?: unknown };

function readCar(c: Car) {
  if (c?.consent !== true) return { error: "Tick the box to agree to be photographed." };
  const colour = clean(c.colour, 30), model = clean(c.model, 40), plate = cleanPlate(c.plate);
  if (!colour || !model) return { error: "Add the colour and the model of your car." };
  if (!plate) return { error: "Enter your number plate." };
  return { colour, model, plate, removeOthers: c.removeOthers !== false, agreedAt: c.agreedAt };
}

export async function createBooking(uid: string, b: { day?: unknown; part?: unknown; spot?: unknown; car?: Car; internal?: boolean }) {
  const car = readCar(b.car ?? {});
  if ("error" in car) return { error: car.error };
  const today = dubaiToday(), day = String(b.day ?? "");
  if (!DATE_RE.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`)) || day < today) return { error: "Pick a day." };
  if (day > addDays(today, MAX_DAYS_AHEAD)) return { error: `Pick a day within the next ${MAX_DAYS_AHEAD} days.` };
  // A slot that started while the driver was typing in their car is still fine, until it is over.
  const now = b.part === "Now" && day === today, slot = now ? null : slotsLeft(day, Date.now() - SLOT_MIN * 60e3).find((x) => x === b.part);
  if (!now && !slot) return { error: "Pick a time." };

  await ensureSchema();
  const open = (await sql.query(
    `select count(*)::int as n from ms_bookings b left join ms_requests r on r.code = b.code
     where b.user_id = $1 and (b.status in ('waiting', 'accepted') or (b.status = 'live' and b.photos = 0 and coalesce(r.status, 'done') <> 'done'))
       and (case when b.part = 'Now' then b.created_at > now() - interval '1 day' else b.climb_on >= $2::date end)
       and not (b.climb_on = $2::date and b.slot <= $3 and b.slot is not null and r.accepted_pid is null)`, // a slot that ended without a photographer
    [uid, today, clockNow(Date.now(), SLOT_MIN)],
  )) as Row[];
  if (Number(open[0]?.n ?? 0) >= MAX_OPEN) return { error: `You already have ${MAX_OPEN} bookings. Cancel one to book another.` };

  // The agreement is on record, under its own code, before any photographer can see the booking.
  const code = await recordConsent(car.removeOthers, car.agreedAt);
  if (!code) return { error: "Couldn't book. Please try again." };
  try {
    await keepPlate(code, car.plate, day);
    const r = (await sql.query(
      `with b as (
         insert into ms_bookings (user_id, climb_on, part, slot, colour, model, internal, spot, code, status, live_at)
         values ($1, $2::date, $3, $10, $4, $5, $6, $7, $8, $9::text, case when $9::text = 'live' then now() end)
         returning id, code, colour, model, user_id, internal, spot, status),
       r as (insert into ms_requests (code, colour, model, user_id, internal, spot)
         select code, colour, model, user_id, internal, spot from b where status = 'live'),
       l as (insert into beta_links (kind, value, user_id) select 'code', code, user_id from b on conflict do nothing)
       select id::int from b`,
      [uid, day, slot ? partOfDay(slot) : "Now", car.colour, car.model, b.internal === true, spotOf(b.spot).id, code, day === today ? "live" : "waiting", slot],
    )) as Row[];
    return { id: Number(r[0].id), code };
  } catch (e) {
    await withdraw(code).catch(() => {});
    throw e;
  }
}

/** Bookings whose day has come become live jobs: the plate moves to where the erase job reads it, the photographers stay. */
export async function goLive() {
  await ensureSchema();
  await firstTakers();
  const due = (await sql.query(
    `select id::int, code from ms_bookings where status in ('waiting', 'accepted') and code is not null and climb_on = $1::date order by id limit 20`,
    [dubaiToday()],
  )) as { id: number; code: string }[];
  for (const b of due) {
    try {
      await showPlateToJob(b.code);
    } catch {
      continue; // the photo store didn't answer: the next call tries again
    }
    await sql.query(
      `with b as (update ms_bookings set status = 'live', live_at = now() where id = $1 and status in ('waiting', 'accepted')
         returning code, colour, model, user_id, internal, spot, accepted_pid, accepted_name, accepted_at)
       insert into ms_requests (code, colour, model, user_id, internal, spot, status, accepted_pid, accepted_name, accepted_at)
       select code, colour, model, user_id, internal, spot, case when accepted_pid is null then 'waiting' else 'accepted' end, accepted_pid, accepted_name, accepted_at
       from b on conflict (code) do nothing`,
      [b.id],
    );
  }
}

/** Every accepted job has its photographer in ms_takers, also when it was accepted in the old app, which knows only accepted_pid. */
const firstTakers = () =>
  sql.query(
    `insert into ms_takers (code, place, pid, name, accepted_at, opened_at, done_at, photos)
     select r.code, 1, r.accepted_pid, coalesce(r.accepted_name, ''), coalesce(r.accepted_at, now()), r.shooting_at, r.done_at, r.photos from ms_requests r
       where r.accepted_pid is not null and not exists (select 1 from ms_takers k where k.code = r.code and k.pid = r.accepted_pid)
     union all
     select b.code, 1, b.accepted_pid, coalesce(b.accepted_name, ''), coalesce(b.accepted_at, now()), null, null, 0 from ms_bookings b
       where b.status = 'accepted' and b.code is not null and b.accepted_pid is not null and not exists (select 1 from ms_takers k where k.code = b.code and k.pid = b.accepted_pid)
     on conflict do nothing`,
  );

// ---------- what the driver sees ----------
export type BookingView = {
  id: number; code: string | null; day: string; part: string; spot: SpotId; colour: string; model: string; state: State;
  photographers: string[]; // first names, in the order they accepted
  toCome: string[]; // the ones who haven't sent their photos yet
  unanswered: boolean; // nobody has accepted it
  sharing: string | null; // the driver's live location is on until then
  photos: number; ready: number; held: number; waiting: number; askedAt: string; cancel: boolean;
};

const VIEW = `
  select b.id::int, b.code, to_char(b.climb_on, 'YYYY-MM-DD') as day, coalesce(b.slot, b.part) as part, b.spot, b.colour, b.model, b.status, b.created_at, b.live_at,
    b.photos, b.ready, b.held, b.waiting, b.ready_at, b.last_upload_at, b.counted_at, r.status as job,
    coalesce(k.names, case when coalesce(r.accepted_pid, b.accepted_pid) is not null then array[coalesce(r.accepted_name, b.accepted_name, '')] end) as names, k.to_come,
    (select l.until from ms_live l where l.code = b.code and l.until > now()) as sharing,
    case when p.last_run_ok then p.last_run_start end as good_pass, p.last_run_end
  from ms_bookings b left join ms_requests r on r.code = b.code left join beta_pending p on p.id = 1
    left join lateral (select array_agg(t.name order by t.place) as names, array_agg(t.name order by t.place) filter (where t.done_at is null) as to_come
      from ms_takers t where t.code = b.code) k on true`;

const namesOf = (v: unknown) => ((v as string[] | null) ?? []).map((n) => String(n || "Your photographer"));
const factsOf = (r: Row): Facts => ({
  status: String(r.status), job: (r.job as string) ?? null, day: String(r.day), part: String(r.part), accepted: namesOf(r.names).length > 0, hasCode: !!r.code,
  bookedAt: ms(r.created_at)!, photos: Number(r.photos), ready: Number(r.ready), held: Number(r.held), waiting: Number(r.waiting),
  wasReady: !!r.ready_at, lastUploadAt: ms(r.last_upload_at), processedUpTo: ms(r.good_pass),
});

/** Look in the photo store only when something can have changed: after a pass of the erase job, or when 24 hours or 7 days are up. */
function needsCount(r: Row, now = Date.now()) {
  if (r.status !== "live" || !r.code) return false;
  const counted = ms(r.counted_at), pass = ms(r.last_run_end), live = ms(r.live_at) ?? ms(r.created_at)!, ready = ms(r.ready_at);
  if (counted === null) return Number(r.photos) > 0 || (pass !== null && pass > live);
  if (pass !== null && pass > counted && now - Math.max(live, ms(r.last_upload_at) ?? 0) < 36 * 3600e3) return true;
  return ready !== null && [1, 8].some((d) => now > ready + d * 864e5 && counted < ready + d * 864e5);
}

async function count(r: Row) {
  const g = await galleryOf(String(r.code));
  await sql.query(
    `update ms_bookings set ready = $2, held = greatest(held, $3), waiting = $4, counted_at = now(),
       ready_at = case when $2 > 0 then coalesce(ready_at, now()) else ready_at end where id = $1`,
    [r.id, g.photos.length, g.held, g.waiting],
  );
  Object.assign(r, { ready: g.photos.length, held: Math.max(Number(r.held), g.held), waiting: g.waiting });
  if (!g.photos.length) return;
  if (!r.ready_at) r.ready_at = new Date().toISOString();
  // Drone photos can arrive before anybody accepts. The driver has their photos then, so nobody needs to drive out any more.
  await sql.query(`update ms_requests set status = 'done', done_at = now() where code = $1 and status = 'waiting'`, [r.code]);
}

async function views(rows: Row[]): Promise<BookingView[]> {
  await Promise.all(rows.filter((r) => needsCount(r)).slice(0, 8).map((r) => count(r).catch(() => {})));
  return rows.map((r) => {
    const state = stateOf(factsOf(r));
    return {
      id: Number(r.id), code: (r.code as string) ?? null, day: String(r.day), part: String(r.part), spot: spotOf(r.spot).id, colour: String(r.colour),
      model: String(r.model), state, photographers: namesOf(r.names), toCome: namesOf(r.to_come), unanswered: r.status === "waiting" || r.job === "waiting",
      sharing: r.sharing ? new Date(r.sharing as string).toISOString() : null,
      photos: Number(r.photos), ready: Number(r.ready), held: Number(r.held), waiting: Number(r.waiting),
      askedAt: new Date((r.live_at ?? r.created_at) as string).toISOString(), cancel: canCancel(state),
    };
  });
}

/** Codes saved on this phone by the old app become bookings too, so nobody loses photos. */
async function adopt(uid: string, codes: string[]) {
  const mine = [...new Set(codes.filter((c) => CODE_RE.test(c)))].slice(0, 10);
  if (!mine.length) return;
  const have = ((await sql.query(`select code from ms_bookings where code = any($1::text[])`, [mine])) as Row[]).map((r) => r.code);
  for (const code of mine.filter((c) => !have.includes(c))) {
    const agreed = Date.parse((await readJson<{ consentAt?: string }>(`codes/${code}.json`))?.consentAt ?? "");
    if (!Number.isFinite(agreed)) continue;
    const made = (await sql.query(
      `insert into ms_bookings (user_id, climb_on, part, colour, model, internal, spot, code, status, live_at, created_at, photos, last_upload_at)
       select coalesce((select user_id from beta_links where kind = 'code' and value = $2), $1), $4::date, 'Now', coalesce(r.colour, ''), coalesce(r.model, ''),
         coalesce(r.internal, false), coalesce(r.spot, 'moreeb'), $2, 'live', coalesce(r.created_at, $3::timestamptz), coalesce(r.created_at, $3::timestamptz),
         coalesce(r.photos, 0), r.last_upload_at
       from (select 1) x left join ms_requests r on r.code = $2 on conflict do nothing returning id::int, code, held, ready_at`,
      [uid, code, new Date(agreed).toISOString(), dubaiToday(agreed)],
    )) as Row[];
    if (made[0]) await count(made[0]).catch(() => {}); // its photos may have come long ago
  }
}

const MINE = `(b.user_id = $1 or b.code = any($2::text[]))`;

/** Every booking of this phone, newest first. */
export async function bookingsOf(uid: string, codes: string[] = []) {
  await ensureSchema();
  await Promise.all([adopt(uid, codes), goLive()]);
  return views((await sql.query(`${VIEW} where ${MINE} and b.status <> 'cancelled' order by b.climb_on desc, b.id desc limit 60`, [uid, codes])) as Row[]);
}

/** One booking, by its number, or by a code from an old link. */
export async function bookingOf(uid: string, ref: string, codes: string[] = []) {
  await ensureSchema();
  const byCode = CODE_RE.test(ref);
  await Promise.all([byCode ? adopt(uid, [ref]) : null, goLive()]);
  const rows = (await sql.query(`${VIEW} where ${MINE} and ${byCode ? "b.code = $3" : "b.id = $3::bigint"}`, [uid, byCode ? [...codes, ref] : codes, byCode ? ref : Number(ref) || 0])) as Row[];
  return (await views(rows))[0] ?? null;
}

/** Cancel, until the first photo is in. For a live job the delete decides: it only matches while no photo has arrived. */
export async function cancelBooking(uid: string, id: unknown) {
  await ensureSchema();
  const r = (await sql.query(
    `with b as (select id, code, status from ms_bookings where id = $1 and user_id = $2 and status in ('waiting', 'accepted', 'live') and photos = 0 and ready = 0),
       d as (delete from ms_requests r using b where r.code = b.code and r.photos = 0 and r.status in ('waiting', 'accepted', 'shooting') returning r.code),
       u as (update ms_bookings x set status = 'cancelled' from b where x.id = b.id and (b.status <> 'live' or exists (select 1 from d)) returning x.code),
       k as (delete from ms_takers t using u where t.code = u.code)
     select code from u`,
    [Number(id) || 0, uid],
  )) as { code: string | null }[];
  if (!r.length) return { error: "Your photos are already in, so this can't be cancelled." };
  if (r[0].code) await Promise.all([withdraw(r[0].code).catch(() => {}), endLive(r[0].code)]);
  return { ok: true };
}

/** A booking from the old app has no plate or agreement yet: add them, and it works like any other. */
export async function addCar(uid: string, id: unknown, c: Car) {
  const car = readCar(c);
  if ("error" in car) return { error: car.error };
  await ensureSchema();
  const b = ((await sql.query(
    `select id::int, to_char(climb_on, 'YYYY-MM-DD') as day from ms_bookings where id = $1 and user_id = $2 and code is null and status in ('waiting', 'accepted') and climb_on >= $3::date`,
    [Number(id) || 0, uid, dubaiToday()],
  )) as { id: number; day: string }[])[0];
  if (!b) return { error: "This booking is no longer open." };
  const code = await recordConsent(car.removeOthers, car.agreedAt);
  if (!code) return { error: "Couldn't save your car. Please try again." };
  await keepPlate(code, car.plate, b.day);
  await sql.query(
    `with b as (update ms_bookings set code = $2, colour = $3, model = $4 where id = $1 and code is null returning code, user_id)
     insert into beta_links (kind, value, user_id) select 'code', code, user_id from b on conflict do nothing`,
    [b.id, code, car.colour, car.model],
  );
  await goLive();
  return { id: b.id, code };
}

/** Called for every photo that has reached the store. */
export async function photoArrived(code: string, pid: string) {
  await ensureSchema();
  await sql.query(`update ms_takers set photos = photos + 1 where code = $1 and pid = $2`, [code, pid]);
  await sql.query(`update ms_requests set photos = photos + 1, last_upload_at = now() where code = $1`, [code]);
  await sql.query(`update ms_bookings set photos = photos + 1, last_upload_at = now() where code = $1`, [code]);
}
