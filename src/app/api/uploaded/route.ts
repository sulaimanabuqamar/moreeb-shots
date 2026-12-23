import { CODE_RE, PHOTO_ID_RE, PID_RE, photoPath } from "@/lib/codes";
import { exists, json, putOnce } from "@/lib/store";
import { markPending } from "@/lib/pending";
import { photoArrived } from "@/lib/requests";

// Called after both files of a photo are in the store. Leaves a content-free counter marker
// so stats can count uploads even after unsold photos are deleted.
export async function POST(req: Request) {
  const { code, id, pid, drone, last } = await req.json().catch(() => ({}));
  if (drone === true) {
    // A drone shot (no driver code yet): tell the erase job there is work.
    if (!PHOTO_ID_RE.test(id) || !PID_RE.test(pid)) return json({ error: "Bad request." }, 400);
    if (!(await exists(`unsorted/${pid}/${id}/full.jpg`))) return json({ error: "Photo not found." }, 404);
    await markPending(last === true);
    return json({ ok: true });
  }
  if (!CODE_RE.test(code) || !PHOTO_ID_RE.test(id) || !PID_RE.test(pid))
    return json({ error: "Bad request." }, 400);
  if (!(await exists(`photographers/${pid}.json`))) return json({ error: "Unknown photographer code." }, 401);
  const [p, f] = await Promise.all([
    exists(photoPath(code, id, pid, "preview")),
    exists(photoPath(code, id, pid, "full")),
  ]);
  if (!p || !f) return json({ error: "Photo files not found." }, 404);
  const first = await putOnce(`uploads/${code}/${id}__${pid}.json`, {});
  if (first) await photoArrived(code); // counts it on the driver's photographer request, if there is one (once, even if the phone confirms it again)
  await markPending(last === true); // the erase job picks it up within a few minutes
  return json({ ok: true });
}
