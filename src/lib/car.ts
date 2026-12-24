// The driver's car, kept on their phone: typed once, used for every booking. The plate is sent only with a booking.
import type { T } from "./i18n";
import { PLACES, joinPlate } from "./plate";

export type Car = { colour: string; model: string; place: string; letters: string; number: string; removeOthers: boolean; agreedAt: string };
const KEY = "ms_car";
const EMPTY: Car = { colour: "", model: "", place: "", letters: "", number: "", removeOthers: true, agreedAt: "" };

/** What is saved so far. The old app kept only the colour, the model and the emirate, so those are filled in. */
export function savedCar(): Car {
  try {
    const place = localStorage.getItem("ms_place") || "";
    return { ...EMPTY, ...(PLACES.some(([v]) => v === place) ? { place } : {}), ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return EMPTY;
  }
}
export function saveCar(c: Car) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {}
}
/** Everything a booking needs, the agreement included. */
export const carReady = (c: Car) => !!(c.colour && c.model && c.place && c.number && c.agreedAt);

/** "White Patrol"; typed in Arabic, the model comes first: "باترول أبيض". */
export const carName = (c: { colour: string; model: string }) => (/[\u0600-\u06ff]/.test(c.colour) ? `${c.model} ${c.colour}` : `${c.colour} ${c.model}`).trim();
/** "Dubai G 47213", as the driver reads it. */
export function plateText(t: T, c: Car) {
  const place = PLACES.find(([v]) => v === c.place)?.[1];
  return [place && c.place !== "OTHER" ? t(place) : "", c.letters, c.number].filter(Boolean).join(" ");
}
/** As sent to the server: the plate in one line, and the agreement. */
export const carForServer = (c: Car) => ({
  colour: c.colour, model: c.model, plate: joinPlate(c.place, c.letters, c.number), removeOthers: c.removeOthers, consent: !!c.agreedAt, agreedAt: c.agreedAt,
});
