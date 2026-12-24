// Server only. Where photographers work, and the spots where a driver has bought a photo (the ticks on the map).
import { ensureSchema, sql } from "./db";
import { DEFAULT_SPOT, SPOTS, isSpot, type SpotId } from "./spots";

type Row = Record<string, unknown>;

/** The spots a photographer ticked. Nobody has chosen yet: Tal Moreeb. */
export async function workSpots(pid: string): Promise<SpotId[]> {
  await ensureSchema();
  const r = ((await sql.query(`select spots from ms_work_spots where pid = $1`, [pid])) as Row[])[0];
  const list = ((r?.spots as string[]) ?? []).filter(isSpot);
  return list.length ? list : [DEFAULT_SPOT];
}

export async function setWorkSpots(pid: string, spots: unknown) {
  const list = SPOTS.map((s) => s.id).filter((id) => Array.isArray(spots) && spots.includes(id));
  if (!list.length) return { error: "Keep at least one spot ticked." };
  await ensureSchema();
  await sql.query(
    `insert into ms_work_spots (pid, spots, updated_at) values ($1, $2::text[], now())
     on conflict (pid) do update set spots = excluded.spots, updated_at = now()`,
    [pid, list],
  );
  return { spots: list };
}

/** How many photographers cover each spot: people who have gone on duty or chosen their spots. Team tests never count. */
export async function coverage(): Promise<Record<string, number>> {
  await ensureSchema();
  const r = (await sql.query(
    `select s as spot, count(distinct l.value)::int as n
     from beta_links l join beta_users u on u.id = l.user_id and not u.internal
     left join ms_duty d on d.pid = l.value left join ms_work_spots w on w.pid = l.value
     cross join lateral unnest(coalesce(w.spots, array['${DEFAULT_SPOT}'])) as s
     where l.kind = 'pid' and (d.pid is not null or w.pid is not null) group by 1`,
  )) as Row[];
  return Object.fromEntries(SPOTS.map((s) => [s.id, Number(r.find((x) => x.spot === s.id)?.n ?? 0)]));
}

/** A spot is collected once this driver has bought a photo taken there. */
export async function collected(uid: string): Promise<SpotId[]> {
  await ensureSchema();
  const r = (await sql.query(
    `select spot from ms_sales where user_id = $1
        or code in (select value from beta_links where kind = 'code' and user_id = $1 union select code from ms_bookings where user_id = $1 and code is not null)
     union select spot from ms_album where user_id = $1`,
    [uid],
  )) as Row[];
  return SPOTS.map((s) => s.id).filter((id) => r.some((x) => x.spot === id));
}

/** Where a code's photos were taken: the spot of its booking. Without one, Tal Moreeb. */
export async function spotOfCode(code: string): Promise<SpotId> {
  await ensureSchema();
  const r = ((await sql.query(
    `select coalesce((select spot from ms_bookings where code = $1), (select spot from ms_requests where code = $1), (select spot from ms_sales where code = $1 order by at desc limit 1)) as spot`,
    [code],
  )) as Row[])[0];
  return isSpot(r?.spot) ? r.spot : DEFAULT_SPOT;
}

/** The same for a share link, so its page names the right place. */
export async function spotOfShare(token: string): Promise<SpotId> {
  await ensureSchema();
  const r = ((await sql.query(`select code from ms_shares where token = $1`, [token])) as Row[])[0];
  return r ? spotOfCode(String(r.code)) : DEFAULT_SPOT;
}
