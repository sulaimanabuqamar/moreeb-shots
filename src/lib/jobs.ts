// Server only. The photographer's side of a booking: a job. Jobs for today are rows in ms_requests, jobs for a later day rows in
// ms_bookings (see bookings.ts). A job is named by its booking number; one asked for in the old app, by its code.
// Up to three photographers can accept the same job (ms_takers). Each sends their own photos, the driver buys the ones they like,
// and every sale goes to whoever took that photo.
import { goLive } from "./bookings";
import { carName } from "./car";
import { plateOf } from "./consent";
import { ensureSchema, sql } from "./db";
import { SLOT_MIN, bySoonest, clockNow, dubaiToday, timeHasCome } from "./days";
import { clearLive, endLive, whereIs, type Where } from "./live";
import { firstName } from "./names";
import { spotOf, type SpotId } from "./spots";
import { workSpots } from "./workSpots";

type Row = Record<string, unknown>;
export const KEEP_DAYS = 3;
export const MAX_TAKERS = 3;

export type Job = {
  ref: string; day: string; part: string; spot: SpotId; colour: string; model: string;
  photos: number; // sent by this photographer
  status: "new" | "mine" | "done"; // mine = accepted by this photographer, done = their photos are sent
  live: boolean; // its day has come: photos can be added
  others: number; // other photographers who accepted it too
  plate: string | null; // for the photographers who accepted it, until they have sent their photos
  sharing: string | null; // the driver's live location is on until then
};
export type OneJob = Job & { code: string; time: boolean; taking: boolean; where: Where | null };

// $1 is always the photographer. m = their own place on the job, others = everybody else's.
const OTHERS = (code: string) => `(select count(*)::int from ms_takers k where k.code = ${code} and k.pid <> $1)`;
const LIVE = `
  select coalesce(b.id::text, r.code) as ref, r.code, coalesce(to_char(b.climb_on, 'YYYY-MM-DD'), to_char(r.created_at at time zone 'Asia/Dubai', 'YYYY-MM-DD')) as day,
    coalesce(b.slot, b.part, 'Now') as part, r.spot, r.colour, r.model, true as live, r.photos = 0 and r.status <> 'done' as open,
    m.pid is not null as mine, coalesce(m.photos, 0) as photos, m.done_at, m.opened_at, ${OTHERS("r.code")} as others,
    (select l.until from ms_live l where l.code = r.code and l.until > now()) as sharing
  from ms_requests r left join ms_bookings b on b.code = r.code left join ms_takers m on m.code = r.code and m.pid = $1`;
// A booking made in the old app has no code until its driver adds the plate. Until then only one photographer can take it.
const LATER = `
  select b.id::text as ref, coalesce(b.code, '') as code, to_char(b.climb_on, 'YYYY-MM-DD') as day, coalesce(b.slot, b.part) as part, b.spot, b.colour, b.model,
    false as live, b.code is not null or b.status = 'waiting' as open, m.pid is not null or b.accepted_pid = $1 as mine, 0 as photos, null::timestamptz as done_at,
    null::timestamptz as opened_at, ${OTHERS("b.code")} as others, null::timestamptz as sharing
  from ms_bookings b left join ms_takers m on m.code = b.code and m.pid = $1`;
// Still worth driving to: "now" for a day while nobody has it and for an hour once somebody does, a slot until its half hour is over,
// the old times of day until that day ends.
const NEW = `(case when coalesce(b.part, 'Now') = 'Now' then r.created_at > now() - (case when r.accepted_pid is null then interval '1 day' else interval '1 hour' end)
  else b.climb_on > $3::date or (b.climb_on = $3::date and (b.slot is null or b.slot > $4)) end)`;
// An accepted job stays a day longer, for photos that are only sent after midnight.
const KEPT = `(case when coalesce(b.part, 'Now') = 'Now' then r.created_at > now() - interval '2 days' else b.climb_on >= $2::date - 1 end)`;

const job = (r: Row, plate: string | null = null): Job => ({
  ref: String(r.ref), day: String(r.day), part: String(r.part), spot: spotOf(r.spot).id, colour: String(r.colour), model: String(r.model), photos: Number(r.photos),
  status: !r.mine ? "new" : r.done_at ? "done" : "mine", live: r.live === true, others: Number(r.others), plate,
  sharing: r.mine && r.sharing ? new Date(r.sharing as string).toISOString() : null,
});

/** The name drivers see: the first name from sign-up. People who gave a name for duty in the old app keep that one. */
export async function dutyOf(pid: string, uid: string): Promise<{ on: boolean; name: string }> {
  await ensureSchema();
  const r = ((await sql.query(
    `select (select display_name from ms_duty where pid = $1) as given, coalesce((select on_duty from ms_duty where pid = $1), false) as on_duty,
       (select name from beta_users where id = $2) as signed_up`,
    [pid, uid],
  )) as Row[])[0];
  return { on: r.on_duty === true, name: firstName(r.given || r.signed_up) };
}

export async function setDuty(pid: string, uid: string, on: boolean) {
  const { name } = await dutyOf(pid, uid);
  await sql.query(
    `insert into ms_duty (pid, display_name, on_duty, updated_at) values ($1, $2, $3, now())
     on conflict (pid) do update set on_duty = excluded.on_duty, updated_at = now()`,
    [pid, name, on],
  );
  return { ok: true, name, on };
}

/** The colour, model, photographers and times of a job are deleted 3 days after it; the driver's booking stays in their list. */
async function cleanup() {
  await Promise.all([sql.query(`delete from ms_requests where created_at < now() - interval '${KEEP_DAYS} days'`), clearLive()]);
  await sql.query(
    `delete from ms_takers k where not exists (select 1 from ms_requests r where r.code = k.code)
       and not exists (select 1 from ms_bookings b where b.code = k.code and b.status in ('waiting', 'accepted'))`,
  );
}

/** Jobs: new ones at the spots this photographer works at (when on duty), theirs, and the ones they finished today. */
export async function jobsFor(pid: string, uid: string) {
  await ensureSchema();
  await goLive();
  const today = dubaiToday(), over = clockNow(Date.now(), SLOT_MIN); // slots that started by then are over
  const [duty, spots] = await Promise.all([dutyOf(pid, uid), workSpots(pid), cleanup()]);
  const [open, openLater, mine, mineLater, done, sale] = (await Promise.all([
    // The 30 newest, so a new driver always shows.
    duty.on ? sql.query(`${LIVE} where r.photos = 0 and r.status <> 'done' and m.pid is null and ${OTHERS("r.code")} < ${MAX_TAKERS} and r.spot = any($2::text[]) and ${NEW} order by r.created_at desc limit 30`, [pid, spots, today, over]) : [],
    duty.on
      ? sql.query(
          `${LATER} where b.climb_on >= $3::date and b.spot = any($2::text[]) and m.pid is null
             and (b.status = 'waiting' or (b.status = 'accepted' and b.code is not null and ${OTHERS("b.code")} < ${MAX_TAKERS})) order by b.climb_on, b.id limit 30`,
          [pid, spots, today],
        )
      : [],
    sql.query(`${LIVE} where m.done_at is null and m.pid is not null and ${KEPT} order by m.accepted_at limit 60`, [pid, today]),
    sql.query(`${LATER} where b.status = 'accepted' and (m.pid is not null or b.accepted_pid = $1) and b.climb_on >= $2::date order by b.climb_on, b.id limit 60`, [pid, today]),
    sql.query(`${LIVE} where (m.done_at at time zone 'Asia/Dubai')::date = $2::date order by m.done_at desc limit 20`, [pid, today]),
    // The latest sale of the last quarter of an hour, so the photographer sees it happen.
    sql.query(
      `select s.share_aed::float as share, coalesce(b.colour, r.colour, '') as colour, coalesce(b.model, r.model, '') as model from ms_sales s
         left join ms_bookings b on b.code = s.code left join ms_requests r on r.code = s.code
       where s.pid = $1 and s.at > now() - interval '15 minutes' order by s.at desc limit 1`,
      [pid],
    ),
  ])) as Row[][];
  const withPlate = async (r: Row) => job(r, r.code ? await plateOf(String(r.code)).catch(() => null) : null);
  return {
    ...duty,
    spots,
    open: [...open.reverse(), ...openLater].map((r) => job(r)).sort(bySoonest),
    mine: (await Promise.all([...mine, ...mineLater].map(withPlate))).sort(bySoonest),
    done: done.map((r) => job(r)),
    sale: sale[0] ? { share: Number(sale[0].share), car: carName({ colour: String(sale[0].colour), model: String(sale[0].model) }) } : null,
  };
}

async function find(pid: string, ref: string) {
  await ensureSchema();
  await goLive();
  const live = ((await sql.query(`${LIVE} where b.id::text = $2 or r.code = $2`, [pid, ref])) as Row[])[0];
  return live ?? ((await sql.query(`${LATER} where b.id::text = $2 and b.status in ('waiting', 'accepted')`, [pid, ref])) as Row[])[0] ?? null;
}

/** One job, for a photographer who accepted it: the plate to look for, and where the car is while its driver shares that. */
export async function jobOf(pid: string, ref: string): Promise<OneJob | null> {
  const r = await find(pid, ref);
  if (!r?.mine) return null;
  const code = String(r.code), todo = !r.done_at;
  const [plate, where] = await Promise.all([code && todo ? plateOf(code) : null, r.live && todo && r.sharing ? whereIs(code) : null]);
  const j = job(r, plate);
  return { ...j, code: j.live ? code : "", time: timeHasCome(j.day, j.part), taking: !!r.opened_at, where };
}

/** Takes one of the three places. place is unique for a job, so of two photographers reaching for the last one only one gets it. */
const TAKE = (table: string, open: string) => `
  with j as (select code from ${table} where code = $1 and spot = any($4::text[]) and ${open}),
    k as (insert into ms_takers (code, place, pid, name)
      select j.code, p.n, $2, $3 from j, generate_series(1, ${MAX_TAKERS}) as p(n)
      where not exists (select 1 from ms_takers t where t.code = j.code and (t.place = p.n or t.pid = $2)) order by p.n limit 1
      on conflict do nothing returning code, pid, name, accepted_at)
  update ${table} x set status = case when x.status = 'waiting' then 'accepted' else x.status end, accepted_pid = coalesce(x.accepted_pid, k.pid),
    accepted_name = coalesce(x.accepted_name, k.name), accepted_at = coalesce(x.accepted_at, k.accepted_at)
  from k where x.code = k.code returning x.code`;

export async function acceptJob(pid: string, uid: string, ref: string): Promise<{ ok: true } | { error: string } | { full: true } | { gone: true }> {
  const duty = await dutyOf(pid, uid);
  if (!duty.on) return { error: "Turn on On duty first." };
  const spots = await workSpots(pid);
  for (let i = 0; i < 4; i++) {
    const r = await find(pid, ref);
    if (!r) return { gone: true }; // the driver cancelled
    if (r.mine) return { ok: true };
    if (!r.open) return r.code ? { gone: true } : { full: true };
    if (Number(r.others) >= MAX_TAKERS) return { full: true };
    const got = r.code
      ? await sql.query(TAKE(r.live ? "ms_requests" : "ms_bookings", r.live ? "photos = 0 and status <> 'done'" : "status in ('waiting', 'accepted')"), [r.code, pid, duty.name, spots])
      : await sql.query(
          `update ms_bookings set status = 'accepted', accepted_pid = $2, accepted_name = $3, accepted_at = now()
           where id::text = $1 and status = 'waiting' and spot = any($4::text[]) returning id`,
          [ref, pid, duty.name, spots],
        );
    if ((got as unknown[]).length) return { ok: true };
    // Somebody took that place a moment earlier: look again, there may be another.
  }
  return { full: true };
}

/** The photographer opened the job at its time, or started sending photos. Never moves a job backwards. */
export async function startJob(pid: string, ref: string, to: "shooting" | "uploading") {
  const j = await jobOf(pid, ref);
  if (!j) return { error: "This job isn't yours." };
  if (!j.live || (to === "shooting" && !j.time)) return { ok: true };
  await sql.query(`update ms_takers set opened_at = coalesce(opened_at, now()) where code = $1 and pid = $2`, [j.code, pid]);
  await sql.query(
    `update ms_requests set status = $2, shooting_at = coalesce(shooting_at, now())${to === "uploading" ? ", uploading_at = coalesce(uploading_at, now())" : ""}
     where code = $1 and status = any($3::text[])`,
    [j.code, to, to === "shooting" ? ["accepted"] : ["accepted", "shooting"]],
  );
  return { ok: true };
}

/** Photos for a booking come from the photographers who accepted it. A code from the old app that nobody accepted takes them as before. */
export async function mayUpload(code: string, pid: string) {
  await ensureSchema();
  const r = ((await sql.query(
    `select exists (select 1 from ms_takers where code = $1) or exists (select 1 from ms_requests where code = $1 and accepted_pid is not null) as taken,
       exists (select 1 from ms_takers where code = $1 and pid = $2) or exists (select 1 from ms_requests where code = $1 and accepted_pid = $2) as mine`,
    [code, pid],
  )) as { taken: boolean; mine: boolean }[])[0];
  return r.mine || !r.taken;
}

/** The last photo of a batch is in: this photographer is done by itself. More photos can still be added that day. */
export async function closeJob(code: string, pid: string) {
  await ensureSchema();
  await sql.query(`update ms_takers set done_at = coalesce(done_at, now()) where code = $1 and pid = $2`, [code, pid]);
  await sql.query(
    `update ms_requests set status = 'done', done_at = coalesce(done_at, now()) where code = $1 and status <> 'done' and exists (select 1 from ms_takers where code = $1 and pid = $2)`,
    [code, pid],
  );
  // Nobody is still looking for the car: its live location goes.
  const left = (await sql.query(`select 1 from ms_takers where code = $1 and done_at is null limit 1`, [code])) as unknown[];
  if (!left.length) await endLive(code);
}

/** Who took which photos of a booking: photographer to first name. */
export async function takerNames(code: string): Promise<Map<string, string>> {
  await ensureSchema();
  return new Map(((await sql.query(`select pid, name from ms_takers where code = $1`, [code])) as Row[]).map((r) => [String(r.pid), String(r.name || "")]));
}
