// Shared. Dates of climbs are plain days (YYYY-MM-DD, Dubai time).
export const dayLabel = (d: string, year = true) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });

/** Today in Dubai as YYYY-MM-DD. */
export const dubaiToday = () => new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);

export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** The next `n` weekends (Saturday and Sunday, the UAE weekend), from tomorrow on. */
export function nextWeekendDays(n = 6) {
  const out: string[] = [];
  let d = addDays(dubaiToday(), 1);
  while (out.length < n * 2) {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (wd === 6 || wd === 0) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}
