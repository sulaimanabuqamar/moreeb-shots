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

// ---------- times of day ----------
export const PARTS = ["Morning", "Afternoon", "Sunset"] as const;
export type Part = (typeof PARTS)[number];
/** "Now, I'm here" is a time too, only for today. */
export type When = Part | "Now";

/** Sunset in Liwa in minutes after midnight: 17:40 at the end of December, 19:16 in June. */
function sunset(day: string) {
  const n = (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${day.slice(0, 4)}-06-21T00:00:00Z`)) / 864e5;
  return Math.round(18 * 60 + 28 + 48 * Math.cos((2 * Math.PI * n) / 365));
}

/** When a time of day starts and ends, in minutes after midnight in Dubai. */
export function hoursOf(day: string, part: Part): [from: number, to: number] {
  const s = sunset(day);
  return part === "Morning" ? [5 * 60, 12 * 60] : part === "Afternoon" ? [12 * 60, s - 100] : [s - 100, s + 30];
}

const minutesNow = (at: number) => inDubai(at).getUTCHours() * 60 + inDubai(at).getUTCMinutes();

/** The times of day that can still be booked for a day: those already over today are left out. */
export function partsLeft(day: string, at = Date.now()): Part[] {
  const today = dubaiToday(at);
  if (day < today) return [];
  return day > today ? [...PARTS] : PARTS.filter((p) => minutesNow(at) < hoursOf(day, p)[1]);
}

/** Has the moment of this booking come? "Now" always has; Sunset has from the late afternoon on. */
export function timeHasCome(day: string, when: string, at = Date.now()) {
  const today = dubaiToday(at);
  if (day !== today) return day < today;
  const part = PARTS.find((p) => p === when);
  return !part || minutesNow(at) >= hoursOf(day, part)[0];
}
