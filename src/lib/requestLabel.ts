// What a driver's request is doing now, in a few words. Used on Your climb and on Your code.
import { readyTitle } from "./readiness";

export type Req = { code: string; colour: string; model: string; status: string; accepted_name: string | null; processed: boolean };
export type Gal = { exists: boolean; photos?: { sold: boolean }[]; waiting?: number; held?: number };

export function requestLabel(r: Req, gal: Gal | null) {
  if (r.processed) return gal ? readyTitle(gal.photos?.length ?? 0, gal.held ?? 0) : "Removing other cars";
  if (r.status === "waiting") return "Waiting for a photographer";
  if (r.status === "accepted") return `${r.accepted_name ?? "A photographer"} accepted`;
  if (r.status === "shooting") return "Being photographed";
  if (r.status === "uploading") return "Photos uploading";
  return "Removing other cars";
}
