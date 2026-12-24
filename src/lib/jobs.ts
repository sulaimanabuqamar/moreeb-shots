// Server only. The photographer's side of a booking: a job. Jobs for today are rows in ms_requests, jobs for a later day rows in
// ms_bookings (see bookings.ts). A job is named by its booking number; one asked for in the old app, by its code.
import { goLive } from "./bookings";
import { carName } from "./car";
import { plateOf } from "./consent";
import { ensureSchema, sql } from "./db";
import { dubaiToday, timeHasCome } from "./days";
import { firstName } from "./names";
import { spotOf, type SpotId } from "./spots";
import { workSpots } from "./workSpots";

type Row = Record<string, unknown>;
export const KEEP_DAYS = 3;

export type Job = {
  ref: string; day: string; part: string; spot: SpotId; colour: string; model: string; photos: number;
  status: "new" | "mine" | "done"; // mine = accepted by this photographer
  live: boolean; // its day has come: photos can be added
};
export type OneJob = Job & { code: string; plate: string | null; time: boolean; taking: boolean };

const LIVE = `
  select coalesce(b.id::text, r.code) as ref, r.code, coalesce(to_char(b.climb_on, 'YYYY-MM-DD'), to_char(r.created_at at time zone 'Asia/Dubai', 'YYYY-MM-DD')) as day,
    coalesce(b.part, 'Now') as part, r.spot, r.colour, r.model, r.photos, r.status, r.accepted_pid as pid, true as live
  from ms_requests r left join ms_bookings b on b.code = r.code`;
const LATER = `
  select b.id::text as ref, coalesce(b.code, '') as code, to_char(b.climb_on, 'YYYY-MM-DD') as day, b.part, b.spot, b.colour, b.model, 0 as photos, b.status,
    b.accepted_pid as pid, false as live
  from ms_bookings b`;
// Still worth driving to: "Now" for a day, the others until their day ends. An accepted job stays a day longer (more = 1), for photos
// that are only sent after midnight.
const FRESH = (today: string, more = 0) => `(case when coalesce(b.part, 'Now') = 'Now' then r.created_at > now() - interval '${1 + more} days' else b.climb_on >= ${today}::date - ${more} end)`;

const job = (r: Row): Job => ({
  ref: String(r.ref), day: String(r.day), part: String(r.part), spot: spotOf(r.spot).id, colour: String(r.colour), model: String(r.model), photos: Number(r.photos),
  status: !r.pid ? "new" : r.status === "done" ? "done" : "mine", live: r.live === true,
});
const PART_ORDER = ["Now", "Morning", "Afternoon", "Sunset"];
const byTime = (a: Job, b: Job) => Number(b.part === "Now") - Number(a.part === "Now") || a.day.localeCompare(b.day) || PART_ORDER.indexOf(a.part) - PART_ORDER.indexOf(b.part);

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

/** The colour, model and times of a job are deleted 3 days after it; the driver's booking stays in their list. */
const cleanup = () => sql.query(`delete from ms_requests where created_at < now() - interval '${KEEP_DAYS} days'`);

/** Jobs: new ones at the spots this photographer works at (when on duty), theirs, and the ones finished today. */
export async function jobsFor(pid: string, uid: string) {
  await ensureSchema();
  await Promise.all([goLive(), cleanup()]);
  const today = dubaiToday();
  const [duty, spots] = await Promise.all([dutyOf(pid, uid), workSpots(pid)]);
  const [open, openLater, mine, mineLater, done, sale] = (await Promise.all([
    // The 30 newest, so a new driver always shows.
    duty.on ? sql.query(`${LIVE} where r.status = 'waiting' and r.spot = any($1::text[]) and ${FRESH("$2")} order by r.created_at desc limit 30`, [spots, today]) : [],
    duty.on ? sql.query(`${LATER} where b.status = 'waiting' and b.climb_on >= $2::date and b.spot = any($1::text[]) order by b.climb_on, b.id limit 30`, [spots, today]) : [],
    sql.query(`${LIVE} where r.accepted_pid = $1 and r.status not in ('waiting', 'done') and ${FRESH("$2", 1)} order by r.accepted_at`, [pid, today]),
    sql.query(`${LATER} where b.status = 'accepted' and b.accepted_pid = $1 and b.climb_on >= $2::date order by b.climb_on, b.id limit 60`, [pid, today]),
    sql.query(`${LIVE} where r.accepted_pid = $1 and r.status = 'done' and (r.done_at at time zone 'Asia/Dubai')::date = $2::date order by r.done_at desc limit 20`, [pid, today]),
    // The latest sale of the last quarter of an hour, so the photographer sees it happen.
    sql.query(
      `select s.share_aed::float as share, coalesce(b.colour, r.colour, '') as colour, coalesce(b.model, r.model, '') as model from ms_sales s
         left join ms_bookings b on b.code = s.code left join ms_requests r on r.code = s.code
       where s.pid = $1 and s.at > now() - interval '15 minutes' order by s.at desc limit 1`,
      [pid],
    ),
  ])) as Row[][];
  return {
    ...duty,
    spots,
    open: [...open.reverse(), ...openLater].map(job).sort(byTime),
    mine: [...mine, ...mineLater].map(job).sort(byTime),
    done: done.map(job),
    sale: sale[0] ? { share: Number(sale[0].share), car: carName({ colour: String(sale[0].colour), model: String(sale[0].model) }) } : null,
  };
}

async function find(ref: string) {
  await ensureSchema();
  await goLive();
  const live = ((await sql.query(`${LIVE} where b.id::text = $1 or r.code = $1`, [ref])) as Row[])[0];
  return live ?? ((await sql.query(`${LATER} where b.id::text = $1 and b.status in ('waiting', 'accepted')`, [ref])) as Row[])[0] ?? null;
}

/** One job, for the photographer who accepted it. The plate shows to nobody else, and only from its day until the photos are sent. */
export async function jobOf(pid: string, ref: string): Promise<OneJob | null> {
  const r = await find(ref);
  if (!r || r.pid !== pid) return null;
  const j = job(r), code = String(r.code);
  return {
    ...j,
    code: j.live ? code : "",
    plate: j.live && j.status === "mine" ? await plateOf(code) : null,
    time: timeHasCome(j.day, j.part),
    taking: r.status === "shooting" || r.status === "uploading",
  };
}

/** First tap wins: each update only matches while the job is still open. */
export async function acceptJob(pid: string, uid: string, ref: string) {
  const duty = await dutyOf(pid, uid);
  if (!duty.on) return { error: "Turn on On duty first." };
  const r = await find(ref);
  if (!r) return { taken: true };
  const spots = await workSpots(pid);
  const got = r.live
    ? await sql.query(
        `update ms_requests set status = 'accepted', accepted_pid = $2, accepted_name = $3, accepted_at = now()
         where code = $1 and status = 'waiting' and spot = any($4::text[]) returning code`,
        [r.code, pid, duty.name, spots],
      )
    : await sql.query(
        `update ms_bookings set status = 'accepted', accepted_pid = $2, accepted_name = $3, accepted_at = now()
         where id::text = $1 and status = 'waiting' and climb_on >= $5::date and spot = any($4::text[]) returning id`,
        [ref, pid, duty.name, spots, dubaiToday()],
      );
  return (got as unknown[]).length ? { ok: true } : { taken: true };
}

/** The photographer opened the job at its time, or started sending photos. Never moves a job backwards. */
export async function startJob(pid: string, ref: string, to: "shooting" | "uploading") {
  const j = await jobOf(pid, ref);
  if (!j) return { error: "This job isn't yours." };
  if (!j.live || (to === "shooting" && !j.time)) return { ok: true };
  await sql.query(
    `update ms_requests set status = $3, shooting_at = coalesce(shooting_at, now())${to === "uploading" ? ", uploading_at = coalesce(uploading_at, now())" : ""}
     where code = $1 and accepted_pid = $2 and status = any($4::text[])`,
    [j.code, pid, to, to === "shooting" ? ["accepted"] : ["accepted", "shooting"]],
  );
  return { ok: true };
}

/** Photos for a booking come from the photographer who accepted it. A code from the old app that nobody accepted takes them as before. */
export async function mayUpload(code: string, pid: string) {
  await ensureSchema();
  const r = (await sql.query(`select accepted_pid from ms_requests where code = $1`, [code])) as { accepted_pid: string | null }[];
  return !r[0]?.accepted_pid || r[0].accepted_pid === pid;
}

/** The last photo of a batch is in: the job closes by itself. More photos can still be added that day. */
export async function closeJob(code: string, pid: string) {
  await ensureSchema();
  await sql.query(`update ms_requests set status = 'done', done_at = coalesce(done_at, now()) where code = $1 and accepted_pid = $2 and status <> 'done'`, [code, pid]);
}
