// Days, times and places in words, in both languages.
import { addDays, dayLabel, dubaiToday } from "./days";
import type { T } from "./i18n";

export const and = (t: T, a: string, b: string) => t("{a}, {b}", { a, b });
const inside = (s: string) => s[0].toLowerCase() + s.slice(1);

/** "Today", "Tomorrow" or "Sat 26 Dec". */
export function dayWord(t: T, day: string) {
  const today = dubaiToday();
  return day === today ? t("Today") : day === addDays(today, 1) ? t("Tomorrow") : t(dayLabel(day, false));
}
/** "Today", "Today, sunset", "Sat 26 Dec, sunset". */
export const whenWords = (t: T, day: string, part: string) => (part && part !== "Now" ? and(t, dayWord(t, day), t(inside(part))) : dayWord(t, day));

/** Inside a sentence or on a button: "today, sunset", "Sat 26 Dec, sunset". */
export function whenInside(t: T, day: string, part: string) {
  const today = dubaiToday();
  const d = day === today ? t("today") : day === addDays(today, 1) ? t("tomorrow") : t(dayLabel(day, false));
  return part ? and(t, d, t(inside(part))) : d;
}
/** On a job: "now", "sunset today", "sunset tomorrow", "Sat 26 Dec, sunset". */
export function jobTime(t: T, day: string, part: string) {
  const today = dubaiToday(), time = t(inside(part));
  return part === "Now" ? t("now") : day === today ? t("{time} today", { time }) : day === addDays(today, 1) ? t("{time} tomorrow", { time }) : and(t, t(dayLabel(day, false)), time);
}
