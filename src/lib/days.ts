// Shared by the phone and the server. Dates of climbs are plain days (YYYY-MM-DD, Dubai time).
export const dayLabel = (d: string, year = true) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });

const inDubai = (at: number) => new Date(at + 4 * 3600e3);

/** Today in Dubai as YYYY-MM-DD. */
export const dubaiToday = (at = Date.now()) => inDubai(at).toISOString().slice(0, 10);

export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** The first Saturday or Sunday (the UAE weekend) after tomorrow, so it is never the same day as the "Tomorrow" button. */
export function nextWeekendDay(today = dubaiToday()) {
  for (let n = 2; ; n++) {
    const d = addDays(today, n), wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (wd === 6 || wd === 0) return d;
  }
}

// ---------- the time of a booking ----------
// "Now", or a half-hour slot named by its start: "16:30" is 4:30 to 5 PM. The old app offered Morning, Afternoon and Sunset;
// bookings made there keep those words.
export const SLOT_MIN = 30;
const FIRST = 5 * 60, LAST = 23 * 60 + 30; // from 5 AM to midnight
const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const minutesOf = (slot: string) => Number(slot.slice(0, 2)) * 60 + Number(slot.slice(3));
export const SLOTS = Array.from({ length: (LAST - FIRST) / SLOT_MIN + 1 }, (_, i) => clock(FIRST + i * SLOT_MIN));
export const isSlot = (time: string) => SLOTS.includes(time);

export type PartOfDay = "Morning" | "Afternoon" | "Evening";
export const partOfDay = (slot: string): PartOfDay => (slot < "12:00" ? "Morning" : slot < "17:00" ? "Afternoon" : "Evening");

const minutesNow = (at: number) => inDubai(at).getUTCHours() * 60 + inDubai(at).getUTCMinutes();
/** The clock in Dubai, `ago` minutes ago today: "16:05". Slots compare with it as text. */
export const clockNow = (at = Date.now(), ago = 0) => clock(Math.max(0, minutesNow(at) - ago));

/** The slots that can still be booked for a day: today, the ones that haven't started. */
export function slotsLeft(day: string, at = Date.now()): string[] {
  const today = dubaiToday(at);
  return day > today ? SLOTS : day < today ? [] : SLOTS.filter((s) => minutesOf(s) > minutesNow(at));
}

/** Sunset in Liwa in minutes after midnight: 17:40 at the end of December, 19:16 in June. */
export function sunset(day: string) {
  const n = (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${day.slice(0, 4)}-06-21T00:00:00Z`)) / 864e5;
  return Math.round(18 * 60 + 28 + 48 * Math.cos((2 * Math.PI * n) / 365));
}

/** The slots with the best light at a place. `light` = minutes after midnight, or below zero: minutes before sunset. */
export const bestSlots = (day: string, light: number[]) => light.map((m) => clock(Math.floor((m < 0 ? sunset(day) + m : m) / SLOT_MIN) * SLOT_MIN));

/** When a booking starts, in minutes after midnight in Dubai. "Now" comes before everything else that day. */
export function startOf(day: string, time: string) {
  if (isSlot(time)) return minutesOf(time);
  return time === "Morning" ? FIRST : time === "Afternoon" ? 12 * 60 : time === "Sunset" ? sunset(day) - 100 : -1;
}
/** Sorts bookings and jobs, the soonest first. */
export const bySoonest = (a: { day: string; part: string }, b: { day: string; part: string }) => a.day.localeCompare(b.day) || startOf(a.day, a.part) - startOf(b.day, b.part);

/** Minutes until a booking starts; below zero once it has. */
export const minutesUntil = (day: string, time: string, at = Date.now()) => ((Date.parse(day) - Date.parse(dubaiToday(at))) / 864e5) * 1440 + startOf(day, time) - minutesNow(at);

/** Has the moment of this booking come? "Now" always has. */
export const timeHasCome = (day: string, time: string, at = Date.now()) => day < dubaiToday(at) || (day === dubaiToday(at) && startOf(day, time) <= minutesNow(at));

/** Is its half hour over? Only slots end; "Now" and the old times of day last for the whole day. */
export const slotOver = (day: string, time: string, at = Date.now()) => isSlot(time) && minutesUntil(day, time, at) <= -SLOT_MIN;
