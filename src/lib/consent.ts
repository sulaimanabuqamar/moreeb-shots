// Server only. The driver's agreement and number plate, in the private photo store, one small file each per code.
//   codes/MS-XXXX.json         the agreement, its version and its times. Without it no photo can be uploaded to the code.
//   plates/MS-XXXX.json        the plate, once the booking's day has come. The erase job finds cars (and sorts drone photos) by these.
//   plates-later/MS-XXXX.json  the plate of a booking for a later day. The erase job never looks here.
// The store deletes a plate by itself 3 days after the day of the booking.
import { del, put } from "@vercel/blob";
import { newCode } from "./codes";
import { dubaiToday } from "./days";
import { exists, putOnce, readJson } from "./store";

// v5: the same sentence as v4 ("I agree to be photographed, with everyone in my car."), ticked once with the car and
// recorded again for every booking. agreedAt = when the box was ticked, consentAt = this booking.
export const CONSENT_VERSION = 5;
export const PLATE_KEEP_DAYS = 3;

const later = (code: string) => `plates-later/${code}.json`;
const today = (code: string) => `plates/${code}.json`;

/** "dubai g-47213" -> "DUBAI G 47213", or "" when it can't be a plate. */
export function cleanPlate(v: unknown): string {
  const p = String(v ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return /[0-9]/.test(p) && p.length >= 2 && p.length <= 20 ? p : "";
}

/** Records the agreement under a new code nobody sees. */
export async function recordConsent(removeOthers: boolean, agreedAt: unknown): Promise<string | null> {
  const ticked = Date.parse(String(agreedAt ?? ""));
  for (let i = 0; i < 6; i++) {
    const code = newCode();
    const now = new Date().toISOString();
    const ok = await putOnce(`codes/${code}.json`, {
      code,
      consentAt: now,
      agreedAt: Number.isFinite(ticked) && ticked <= Date.now() ? new Date(ticked).toISOString() : now,
      consentVersion: CONSENT_VERSION,
      removeOthers, // erase other cars after upload (the driver can switch it off to keep friends' cars)
    }).catch(() => false);
    if (ok) return code;
  }
  return null;
}

const write = (path: string, plate: string, ttlDays: number) =>
  put(path, JSON.stringify({ plate }), { access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: true, ttlDays });

/** Keeps the plate for a booking on `day`. */
export async function keepPlate(code: string, plate: string, day: string) {
  const ahead = Math.round((Date.parse(day) - Date.parse(dubaiToday())) / 864e5);
  if (ahead > 0) await write(later(code), plate, ahead + PLATE_KEEP_DAYS);
  else await write(today(code), plate, PLATE_KEEP_DAYS);
}

/** The booking's day has come: the plate moves to where the erase job reads it. Safe to call twice. */
export async function showPlateToJob(code: string) {
  const p = (await readJson<{ plate?: string }>(later(code)))?.plate;
  if (!p) return;
  await write(today(code), p, PLATE_KEEP_DAYS);
  await del(later(code)).catch(() => {});
}

// Kept in memory for five minutes, so a photographer's list can refresh without asking the photo store each time.
const seen = new Map<string, { plate: string; at: number }>();
export async function plateOf(code: string): Promise<string | null> {
  const known = seen.get(code);
  if (known && Date.now() - known.at < 5 * 60e3) return known.plate;
  const plate = (await readJson<{ plate?: string }>(today(code)))?.plate ?? (await readJson<{ plate?: string }>(later(code)))?.plate ?? null;
  if (plate) seen.set(code, { plate, at: Date.now() });
  else seen.delete(code);
  if (seen.size > 500) seen.clear();
  return plate;
}

/** The driver cancelled: the agreement and the plate go, so nothing more can be uploaded for them. */
export async function withdraw(code: string) {
  seen.delete(code);
  const files = [`codes/${code}.json`, today(code), later(code)];
  const there = (await Promise.all(files.map((f) => exists(f).catch(() => true)))).map((e, i) => (e ? files[i] : "")).filter(Boolean);
  if (there.length) await del(there);
}
