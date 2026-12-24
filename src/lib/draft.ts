// Browser only. The booking being made, kept while the driver is on Your car. finish = book it as soon as they are back.
import type { SpotId } from "./spots";

export type Draft = { spot: SpotId; day: string; part: string | null; finish?: boolean };
const KEY = "ms_draft";

export function keepDraft(d: Draft) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(d));
  } catch {}
}
/** Reads it once: the next booking starts fresh. */
export function takeDraft(): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) || "null");
    sessionStorage.removeItem(KEY);
    return d;
  } catch {
    return null;
  }
}
