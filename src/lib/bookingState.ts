// What is happening with a booking, worked out from its row. Shared by the server and the tests; the words are in the screens.
import { UNSOLD_TTL_MS } from "./codes";
import { dubaiToday, slotOver } from "./days";

export type State =
  | "finding" // no photographer yet
  | "booked" // accepted, for a later day
  | "coming" // accepted, and its day has come
  | "taking" // a photographer opened the job at its time
  | "preparing" // photos are in, other cars are being erased
  | "ready"
  | "not-found" // the driver's car couldn't be found in any photo
  | "gone" // there were photos, nobody bought them, and 24 hours have passed
  | "passed" // its time went by without photos
  | "needs-car" // booked in the old app, which asked for the plate only on the day
  | "cancelled";

export type Facts = {
  status: string; // ms_bookings: waiting, accepted, live, cancelled
  job: string | null; // ms_requests: waiting, accepted, shooting, uploading, done
  day: string;
  part: string; // "Now", a slot ("16:30"), or a time of day from the old app
  accepted: boolean;
  hasCode: boolean;
  bookedAt: number;
  photos: number;
  ready: number;
  held: number;
  waiting: number;
  wasReady: boolean;
  lastUploadAt: number | null;
  processedUpTo: number | null; // start of the last good pass of the erase job: photos from before it are done
};

export const DAY_MS = 864e5;

/** Its moment is over: a day after "Now", when its half hour ended and nobody had accepted, or once its day has ended. */
export const isPast = (b: Pick<Facts, "day" | "part" | "bookedAt" | "accepted">, at = Date.now()) =>
  b.part === "Now" ? at - b.bookedAt > DAY_MS : b.day < dubaiToday(at) || (!b.accepted && slotOver(b.day, b.part, at));

export function stateOf(b: Facts, at = Date.now()): State {
  if (b.status === "cancelled") return "cancelled";
  if (b.ready > 0) return "ready";
  const stillIn = b.lastUploadAt !== null && (b.processedUpTo === null || b.processedUpTo < b.lastUploadAt);
  if (b.wasReady && !stillIn) return "gone";
  if (b.held > 0 && !b.waiting && !stillIn) return "not-found";
  if (b.photos > 0 || b.waiting > 0) return b.lastUploadAt !== null && at - b.lastUploadAt > UNSOLD_TTL_MS ? "gone" : "preparing";
  // A code from the old app that no photographer was ever asked about: it is over, not waiting.
  if (isPast(b, at) || (b.status === "live" && !b.job)) return "passed";
  if (!b.hasCode) return "needs-car";
  if (b.job === "shooting" || b.job === "uploading") return "taking";
  if (b.accepted) return b.day > dubaiToday(at) ? "booked" : "coming";
  return "finding";
}

/** Still ahead or happening: shown first on Bookings. */
export const isOpen = (s: State) => ["finding", "booked", "coming", "taking", "preparing", "needs-car"].includes(s);
/** The driver can cancel until the first photo is in. */
export const canCancel = (s: State) => ["finding", "booked", "coming", "taking", "needs-car"].includes(s);
