// Days, times and places in words, in both languages.
import { SLOT_MIN, addDays, dayLabel, dubaiToday, isSlot, startOf } from "./days";
import type { T } from "./i18n";

export const and = (t: T, a: string, b: string) => t("{a}, {b}", { a, b });
const inside = (s: string) => s[0].toLowerCase() + s.slice(1);

/** "4:30 to 5 PM", "11:30 AM to 12 PM", "11:30 PM to 12 AM". A time of day from the old app stays a word: "sunset". */
export function timeText(time: string) {
  if (!isSlot(time)) return inside(time);
  const from = startOf("", time), to = from + SLOT_MIN;
  const hour = (m: number) => `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${m % 60}` : ""}`, half = (m: number) => (Math.floor(m / 60) % 24 < 12 ? "AM" : "PM");
  return half(from) === half(to) ? `${hour(from)} to ${hour(to)} ${half(to)}` : `${hour(from)} ${half(from)} to ${hour(to)} ${half(to)}`;
}
/** A moment today: "5:12 PM". */
export const clockText = (at: string | number) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Dubai" }).replace(/\s/g, " ");

/** "Today", "Tomorrow" or "Sat 26 Dec". */
export function dayWord(t: T, day: string) {
  const today = dubaiToday();
  return day === today ? t("Today") : day === addDays(today, 1) ? t("Tomorrow") : t(dayLabel(day, false));
}
/** "Today", "Today, 4:30 to 5 PM", "Sat 26 Dec, 4:30 to 5 PM". */
export const whenWords = (t: T, day: string, time: string) => (time && time !== "Now" ? and(t, dayWord(t, day), t(timeText(time))) : dayWord(t, day));

/** Inside a sentence or on a button: "today, 4:30 to 5 PM". */
export function whenInside(t: T, day: string, time: string) {
  const today = dubaiToday();
  const d = day === today ? t("today") : day === addDays(today, 1) ? t("tomorrow") : t(dayLabel(day, false));
  return time ? and(t, d, t(timeText(time))) : d;
}

/** The people coming, in one word group: "Hamdan", "Hamdan and Noura", "3 photographers". */
export const people = (t: T, names: string[]) => (names.length < 2 ? (names[0] ?? "") : names.length === 2 ? t("{a} and {b}", { a: names[0], b: names[1] }) : t(`${names.length} photographers`));
