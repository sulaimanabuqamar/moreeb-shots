import { CODE_RE, PHOTO_ID_RE, PID_RE, photoPath } from "@/lib/codes";
import { exists, json, putOnce } from "@/lib/store";

// Called after both files of a photo are in the store. Leaves a content-free counter marker
// so stats can count uploads even after unsold photos are deleted.
export async function POST(req: Request) {
  const { code, id, pid, pin } = await req.json().catch(() => ({}));
  if (!process.env.PHOTOGRAPHER_PIN || pin !== process.env.PHOTOGRAPHER_PIN)
    return json({ error: "Wrong photographer PIN." }, 401);
  if (!CODE_RE.test(code) || !PHOTO_ID_RE.test(id) || !PID_RE.test(pid))
    return json({ error: "Bad request." }, 400);
  const [p, f] = await Promise.all([
    exists(photoPath(code, id, pid, "preview")),
    exists(photoPath(code, id, pid, "full")),
  ]);
  if (!p || !f) return json({ error: "Photo files not found." }, 404);
  await putOnce(`uploads/${code}/${id}__${pid}.json`, {});
  return json({ ok: true });
}
