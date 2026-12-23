// Drive times from where the driver is, worked out on the phone from a grid of times that ships with the app
// (scripts/make-spots-data.py). The location is never sent anywhere.
import { GRID } from "./driveGrid";
import { SPOTS } from "./spots";

const LAT0 = 22.6, LON0 = 51.5, ROWS = 36, COLS = 50, STEP = 0.1;
const cell = (i: number, j: number, k: number) => {
  if (i < 0 || j < 0 || i >= ROWS || j >= COLS) return null;
  const s = GRID.substr((i * COLS + j) * 10 + k * 2, 2);
  return s === ".." ? null : parseInt(s, 36);
};
const km = (a: number, b: number, c: number, d: number) => Math.hypot((a - c) * 111.3, (b - d) * 111.3 * Math.cos((a * Math.PI) / 180));

/** Minutes to each spot, in the order of SPOTS, or null where the grid has no roads nearby (outside the UAE, at sea). */
export function driveMinutes(lat: number, lon: number): (number | null)[] {
  const y = (lat - LAT0) / STEP, x = (lon - LON0) / STEP, i = Math.floor(y), j = Math.floor(x);
  return SPOTS.map((s, k) => {
    const near = km(lat, lon, ...s.at);
    if (near < 12) return Math.max(1, near * 1.3); // close by: about 45 km/h over the straight line
    let sum = 0, w = 0;
    for (const [di, dj] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
      const v = cell(i + di, j + dj, k);
      if (v === null) continue;
      const wt = 1 / (0.02 + (y - i - di) ** 2 + (x - j - dj) ** 2);
      sum += v * wt;
      w += wt;
    }
    return w ? sum / w : null;
  });
}
