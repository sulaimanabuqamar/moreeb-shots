// Server only. A driver asks for a photographer from the car; photographers on duty see open requests
// (colour, model, code) and the first to accept gets it. Only that photographer can then read the plate, to find the car.
import { ensureSchema, sql } from "./db";
import { readJson } from "./store";
import { bookingsForPhotographer } from "./bookings";
import { spotOf } from "./spots";
import { workSpots } from "./workSpots";

export type Status = "waiting" | "accepted" | "shooting" | "uploading" | "done";
export const NAME_RE = /^[\p{L}][\p{L} .'-]{0,29}$/u;
const clean = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
export const KEEP_DAYS = 3;

export async function cleanup() {
  await sql.query(`delete from ms_requests where created_at < now() - interval '${KEEP_DAYS} days'`);
}

export async function createRequest(code: string, colour: unknown, model: unknown, userId: string | null, internal: boolean, spot?: unknown) {
  await ensureSchema();
  await cleanup();
  const c = clean(colour, 30), m = clean(model, 40);
  if (!c || !m) return { error: "Add the colour and the model of your car." };
  // A new request, or new details for one nobody has accepted yet. An accepted request keeps its photographer.
  const r = (await sql.query(
    `insert into ms_requests (code, colour, model, user_id, internal, spot) values ($1, $2, $3, $4, $5, $6)
     on conflict (code) do update set colour = excluded.colour, model = excluded.model, spot = excluded.spot
       where ms_requests.status = 'waiting'
     returning *`,
    [code, c, m, userId, internal, spotOf(spot).id],
  )) as Record<string, unknown>[];
  return { request: r[0] ?? (await getRequest(code)) };
}

export async function getRequest(code: string) {
  await ensureSchema();
  const r = (await sql.query(
    `select r.code, r.colour, r.model, r.spot, r.status, r.created_at, r.accepted_at, r.accepted_name, r.shooting_at,
       r.uploading_at, r.last_upload_at, r.done_at, r.photos,
       -- processed: the erase job finished a good pass that started after the last photo arrived
       (r.last_upload_at is not null and p.last_run_ok and p.last_run_start >= r.last_upload_at and p.last_run_end is not null) as processed
     from ms_requests r left join beta_pending p on p.id = 1 where r.code = $1`,
    [code],
  )) as Record<string, unknown>[];
  return r[0] ?? null;
}

export async function setDuty(pid: string, name: unknown, on: boolean) {
  await ensureSchema();
  const n = clean(name, 30);
  if (!NAME_RE.test(n)) return { error: "Add the name drivers will see: letters only, up to 30." };
  await sql.query(
    `insert into ms_duty (pid, display_name, on_duty, updated_at) values ($1, $2, $3, now())
     on conflict (pid) do update set display_name = excluded.display_name, on_duty = excluded.on_duty, updated_at = now()`,
    [pid, n, on],
  );
  return { ok: true, name: n, on };
}

/** What a photographer sees: their own active requests, and, when on duty, every open one at the spots they work at. */
export async function photographerView(pid: string) {
  await ensureSchema();
  const duty = ((await sql.query(`select display_name, on_duty from ms_duty where pid = $1`, [pid])) as Record<string, unknown>[])[0] ?? null;
  const mine = await sql.query(
    `select code, colour, model, spot, status, created_at, accepted_at, shooting_at, uploading_at, photos
     from ms_requests where accepted_pid = $1 and status <> 'done' and created_at > now() - interval '1 day' order by accepted_at`,
    [pid],
  );
  const spots = await workSpots(pid);
  const open = duty?.on_duty
    ? await sql.query(
        // The 30 newest waiting requests, shown oldest first (before 23 Dec it took the 30 oldest, so a 31st new request never showed).
        `select * from (select code, colour, model, spot, created_at from ms_requests
         where status = 'waiting' and spot = any($1::text[]) and created_at > now() - interval '1 day' order by created_at desc limit 30) t order by created_at`,
        [spots],
      )
    : [];
  // Their sales (Stripe test payments): the total and the latest one, so the booth phone shows each sale.
  const s = ((await sql.query(
    `select count(*)::int as n, coalesce(sum(share_aed), 0)::float as earned,
       (select json_build_object('code', code, 'share', share_aed, 'at', at) from ms_sales where pid = $1 order by at desc limit 1) as last
     from ms_sales where pid = $1`,
    [pid],
  )) as Record<string, unknown>[])[0];
  const bookings = await bookingsForPhotographer(pid, !!duty?.on_duty, spots);
  return { duty, mine, open, bookings, sales: { count: Number(s?.n ?? 0), earned: Number(s?.earned ?? 0), last: s?.last ?? null } };
}

/** The plate of a driver this photographer has accepted and not finished. Nobody else gets it. */
export async function plateFor(code: string, pid: string) {
  await ensureSchema();
  const r = ((await sql.query(
    `select 1 from ms_requests where code = $1 and accepted_pid = $2 and status <> 'done'`, [code, pid],
  )) as unknown[])[0];
  if (!r) return null;
  return (await readJson<{ plate?: string }>(`plates/${code}.json`))?.plate ?? null;
}

/** First tap wins: the update only matches while the request is still waiting. */
export async function accept(code: string, pid: string) {
  await ensureSchema();
  const d = ((await sql.query(`select display_name, on_duty from ms_duty where pid = $1`, [pid])) as Record<string, unknown>[])[0];
  if (!d?.on_duty) return { error: "Go on duty first." };
  const r = (await sql.query(
    `update ms_requests set status = 'accepted', accepted_pid = $2, accepted_name = $3, accepted_at = now()
     where code = $1 and status = 'waiting' and spot = any($4::text[]) returning code`,
    [code, pid, d.display_name, await workSpots(pid)],
  )) as Record<string, unknown>[];
  return r.length ? { ok: true } : { taken: true };
}

const STEP_COL: Record<string, string> = { shooting: "shooting_at", uploading: "uploading_at", done: "done_at" };
const ORDER: Status[] = ["waiting", "accepted", "shooting", "uploading", "done"];

/** The assigned photographer moves the request on. Never moves it backwards. */
export async function advance(code: string, pid: string, to: "shooting" | "uploading" | "done") {
  await ensureSchema();
  const later = ORDER.slice(ORDER.indexOf(to)).map((s) => `'${s}'`).join(",");
  const r = (await sql.query(
    `update ms_requests set status = $3, ${STEP_COL[to]} = coalesce(${STEP_COL[to]}, now())
     where code = $1 and accepted_pid = $2 and status not in (${later}) returning code`,
    [code, pid, to],
  )) as Record<string, unknown>[];
  if (r.length) return { ok: true };
  const cur = ((await sql.query(`select status, accepted_pid from ms_requests where code = $1`, [code])) as Record<string, unknown>[])[0];
  if (!cur || cur.accepted_pid !== pid) return { error: "This request isn't yours." };
  return { ok: true }; // already at or past that step
}

/** Called for every photo uploaded to a code: counts it on the request if there is one. */
export async function photoArrived(code: string) {
  await ensureSchema();
  await sql.query(`update ms_requests set photos = photos + 1, last_upload_at = now() where code = $1`, [code]);
}
