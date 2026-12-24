// Server only. The album: once a driver agrees, every photo they buy stays in one place across visits,
// with the date of each climb. Photos nobody buys keep the 24-hour rule; bought photos outside the album keep 7 days.
import { setTtl } from "@vercel/blob";
import { CODE_RE, PHOTO_ID_RE } from "./codes";
import { ensureSchema, sql } from "./db";
import { listAll, photosFor, soldFor } from "./store";
import { spotOfCode } from "./workSpots";

type Row = Record<string, unknown>;
const ALBUM_KEEP = null; // no expiry while the photo is in the album
const BOUGHT_KEEP_DAYS = 7;

/** The date of a climb in Dubai time, e.g. 2026-12-26. */
export const dubaiDay = (d: Date) => new Date(d.getTime() + 4 * 3600e3).toISOString().slice(0, 10);

export async function hasConsent(uid: string) {
  await ensureSchema();
  return ((await sql.query(`select 1 from ms_album_consent where user_id = $1`, [uid])) as Row[]).length > 0;
}

/** The codes of this account's bookings, plus the ones saved on the phone by the old app. */
async function codesOf(uid: string, phoneCodes: string[]) {
  const r = (await sql.query(
    `select value as code from beta_links where kind = 'code' and user_id = $1
     union select code from ms_bookings where user_id = $1 and code is not null`,
    [uid],
  )) as Row[];
  return [...new Set([...r.map((x) => String(x.code)), ...phoneCodes.filter((c) => CODE_RE.test(c))])].slice(0, 30);
}

async function keep(code: string, id: string, ttlDays: number | null) {
  const files = (await listAll(`img/${code}/${id}/`)).map((b) => b.pathname);
  if (files.length) await setTtl(files, { ttlDays }).catch(() => {});
}

/** Put one bought photo in this account's album (no-op if it isn't bought or is already there). */
export async function addToAlbum(uid: string, code: string, id: string) {
  if (!CODE_RE.test(code) || !PHOTO_ID_RE.test(id)) return false;
  const sold = await soldFor(code);
  if (!sold.has(id)) return false;
  const photo = (await photosFor(code)).find((p) => p.id === id);
  if (!photo) return false;
  const r = (await sql.query(
    `insert into ms_album (code, photo, user_id, climb_on, spot) values ($1, $2, $3, $4, $5) on conflict (code, photo) do nothing returning code`,
    [code, id, uid, dubaiDay(photo.uploadedAt), await spotOfCode(code)],
  )) as Row[];
  if (r.length) await keep(code, id, ALBUM_KEEP);
  return true;
}

/** Called after every purchase: if the buyer keeps an album, the photo goes straight in. */
export async function afterSale(uid: string | null, code: string, id: string) {
  if (!uid || !(await hasConsent(uid))) return false;
  return addToAlbum(uid, code, id);
}

/** The driver agrees to keep an album. Everything they have already bought goes in. */
export async function giveConsent(uid: string, phoneCodes: string[]) {
  await ensureSchema();
  await sql.query(`insert into ms_album_consent (user_id) values ($1) on conflict do nothing`, [uid]);
  let added = 0;
  for (const code of await codesOf(uid, phoneCodes)) {
    for (const id of (await soldFor(code)).keys()) if (await addToAlbum(uid, code, id)) added++;
  }
  return added;
}

export async function albumOf(uid: string) {
  await ensureSchema();
  const consent = await hasConsent(uid);
  const photos = consent
    ? ((await sql.query(
        `select code, photo as id, to_char(climb_on, 'YYYY-MM-DD') as "climbOn", spot from ms_album where user_id = $1 order by climb_on desc, added_at`,
        [uid],
      )) as Row[])
    : [];
  return { consent, photos };
}

/** Take one photo out of the album: it goes back to the 7-day rule for bought photos. */
export async function removeFromAlbum(uid: string, code: string, id: string) {
  await ensureSchema();
  const r = (await sql.query(`delete from ms_album where user_id = $1 and code = $2 and photo = $3 returning code`, [uid, code, id])) as Row[];
  if (r.length) await keep(code, id, BOUGHT_KEEP_DAYS);
  return r.length > 0;
}

/** Leave the album: every photo in it goes back to the 7-day rule, and the agreement is removed. */
export async function leaveAlbum(uid: string) {
  await ensureSchema();
  const r = (await sql.query(`delete from ms_album where user_id = $1 returning code, photo`, [uid])) as Row[];
  for (const x of r) await keep(String(x.code), String(x.photo), BOUGHT_KEEP_DAYS);
  await sql.query(`delete from ms_album_consent where user_id = $1`, [uid]);
  return r.length;
}
