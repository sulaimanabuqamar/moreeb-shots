// Browser only. How far and which way: "350 m north-east of you".
import type { T } from "./i18n";

type At = { lat: number; lon: number };
const WAYS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

/** Metres from a to b, and the direction. */
export function between(a: At, b: At) {
  const y = (b.lat - a.lat) * 111320, x = (b.lon - a.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180);
  return { m: Math.hypot(x, y), way: WAYS[Math.round(((Math.atan2(x, y) * 180) / Math.PI + 360) / 45) % 8] };
}
/** Where the car is, seen from this phone. */
export function fromYou(t: T, you: At, car: At) {
  const { m, way } = between(you, car);
  if (m < 25) return t("Right next to you");
  const far = m < 995 ? `${Math.round(m / 10) * 10} m` : `${m < 9950 ? (m / 1000).toFixed(1) : Math.round(m / 1000)} km`;
  return t(`${far} ${way} of you`);
}
