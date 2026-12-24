// The places on the map where a driver can book a photographer. The first one is Tal Moreeb, where the app started, and it is the
// default everywhere (bookings, requests and photographers from before the Hotspots count as Tal Moreeb).
// Each pin is on a paved road or a car park, outside every nature reserve. Sources for every line: docs/credits.md, "Hotspots".
export type SpotId = "moreeb" | "dune-road" | "fort" | "tropic" | "museum";
export type Spot = {
  id: SpotId;
  name: string;
  short: string; // on the map
  where: string; // inside a sentence
  line: string;
  note?: string;
  best: string;
  bestShort: string; // on the map's card
  light: number[]; // the three times offered first: minutes after midnight, or below zero: minutes before sunset
  town: string; // the nearest town, and the drive from it in minutes
  townMin: number;
  at: [lat: number, lon: number];
  photo: { by: string; licence: string };
};

export const SPOTS: Spot[] = [
  {
    id: "moreeb",
    name: "Tal Moreeb",
    short: "Tal Moreeb",
    where: "at Tal Moreeb",
    line: "One of the tallest dunes in the UAE.",
    best: "Late afternoon, with the sun on the dune.",
    bestShort: "Best in the late afternoon",
    light: [-90, -60, -30],
    town: "Mezaira'a",
    townMin: 35,
    at: [22.97761, 53.78686],
    photo: { by: "Nepenthes", licence: "CC BY-SA 3.0" },
  },
  {
    id: "dune-road",
    name: "The Dune desert road",
    short: "Dune road",
    where: "on the Dune desert road",
    line: "The desert from Dune, Star Wars and Mission: Impossible.",
    note: "The exact film spots aren't public.",
    best: "Early morning or sunset, when the shadows are long.",
    bestShort: "Best early or at sunset",
    light: [7 * 60, -60, -30],
    town: "Mezaira'a",
    townMin: 25,
    at: [23.0102, 53.76133],
    photo: { by: "greeeen2008", licence: "CC BY 3.0" },
  },
  {
    id: "fort",
    name: "Dhafeer Fort",
    short: "Dhafeer Fort",
    where: "at Dhafeer Fort",
    line: "Your car in front of an old desert fort.",
    best: "Morning, with the sun on the gate.",
    bestShort: "Best in the morning",
    light: [8 * 60, 8 * 60 + 30, 9 * 60],
    town: "Mezaira'a",
    townMin: 10,
    at: [23.1267, 53.7547],
    photo: { by: "Nasser Ali Alkhlaifi", licence: "CC BY-SA 4.0" },
  },
  {
    id: "tropic",
    name: "Tropic of Cancer sign",
    short: "Tropic of Cancer",
    where: "at the Tropic of Cancer sign",
    line: "Park on the Tropic of Cancer.",
    best: "Sunset, with the sky behind the sign.",
    bestShort: "Best at sunset",
    light: [-60, -30, -1],
    town: "Hameem",
    townMin: 50,
    at: [23.4364, 54.39115],
    photo: { by: "Manojvarkala", licence: "CC BY-SA 4.0" },
  },
  {
    id: "museum",
    name: "Emirates National Auto Museum",
    short: "Auto Museum",
    where: "at the Emirates National Auto Museum",
    line: "Your car next to a giant globe on wheels.",
    best: "9 AM to 5 PM, when the museum is open.",
    bestShort: "Best from 9 AM to 5 PM",
    light: [10 * 60, 12 * 60, 15 * 60],
    town: "Abu Dhabi city",
    townMin: 45,
    at: [24.09873, 54.41911],
    photo: { by: "Abdulla Al Muhairi", licence: "CC BY 2.0" },
  },
];

export const DEFAULT_SPOT: SpotId = "moreeb";
export const isSpot = (v: unknown): v is SpotId => SPOTS.some((s) => s.id === v);
export const spotOf = (id: unknown): Spot => SPOTS.find((s) => s.id === id) ?? SPOTS[0];

/** "35 min" or "1 h 20 min", to the nearest 5 minutes. */
export function driveTime(min: number) {
  const m = Math.max(5, Math.round(min / 5) * 5);
  const h = Math.floor(m / 60), r = m % 60;
  return h ? `${h} h${r ? ` ${r} min` : ""}` : `${r} min`;
}
export const driveText = (min: number) => `About ${driveTime(min)}`;

/** How many photographers work at a spot, as the driver reads it. */
export const coverText = (n: number) => (n > 0 ? `${n} ${n === 1 ? "photographer works" : "photographers work"} here.` : "Be the first to book here.");
