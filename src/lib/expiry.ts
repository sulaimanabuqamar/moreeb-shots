// When a photo stops being shown: unbought photos are hidden 24 hours after upload; bought ones stay.
import { UNSOLD_TTL_MS } from "./codes";

/** Shown in the gallery right now? */
export function shownNow(p: { ready?: boolean; held?: boolean; uploadedAt: Date }, sold: boolean, now: number): boolean {
  return sold || ((!!p.ready || !!p.held) && now - p.uploadedAt.getTime() < UNSOLD_TTL_MS);
}

/** An unbought photo older than 24 hours: never served again. */
export function expiredUnsold(uploadedAt: Date, sold: boolean, now: number): boolean {
  return !sold && now - uploadedAt.getTime() > UNSOLD_TTL_MS;
}
