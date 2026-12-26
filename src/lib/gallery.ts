// Server only. The photos behind one code, as the driver may see them.
import { shownNow } from "./expiry";
import { UNSOLD_TTL_MS } from "./codes";
import { photosFor, soldFor } from "./store";

export type GalleryPhoto = { id: string; pid: string; sold: boolean; uploadedAt: string; deletesAt: string | null; asShot: boolean }; // asShot = nothing erased; pid = who took it, never sent to the phone
export type Gallery = { photos: GalleryPhoto[]; waiting: number; held: number };

export async function galleryOf(code: string): Promise<Gallery> {
  const [photos, sold] = await Promise.all([photosFor(code), soldFor(code)]);
  const now = Date.now();
  const fresh = (p: { uploadedAt: Date }) => now - p.uploadedAt.getTime() < UNSOLD_TTL_MS;
  return {
    photos: photos
      .filter((p) => shownNow(p, sold.has(p.id), now))
      .map((p) => ({
        id: p.id,
        pid: p.pid,
        sold: sold.has(p.id),
        uploadedAt: p.uploadedAt.toISOString(),
        deletesAt: sold.has(p.id) ? null : new Date(p.uploadedAt.getTime() + UNSOLD_TTL_MS).toISOString(),
        asShot: !!p.held && !p.ready,
      })),
    waiting: photos.filter((p) => !p.ready && !p.held && !sold.has(p.id)).length,
    // Held: the job couldn't tell which car is the driver's, so it erased nothing. Shown as it was taken, and the driver is told.
    held: photos.filter((p) => p.held && !p.ready && !sold.has(p.id) && fresh(p)).length,
  };
}
