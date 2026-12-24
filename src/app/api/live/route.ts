import { moveLive, startLive, stopLive } from "@/lib/live";
import { json } from "@/lib/store";
import { signedUp } from "@/lib/users";

// A driver's live location, for one booking.
// POST { action: "start", uid, id, minutes, lat, lon, acc }   minutes = 15, 30 or 60
// POST { action: "at", uid, id, lat, lon, acc }               { ended: true } once sharing is over
// POST { action: "stop", uid, id }
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const uid = String(b?.uid ?? "");
  if (!(await signedUp(uid))) return json({ error: "Sign up first." }, 401);
  if (b?.action === "start") {
    const r = await startLive(uid, b?.id, b?.minutes, b);
    return json(r, "error" in r ? 400 : 200);
  }
  if (b?.action === "at") return json(await moveLive(uid, b?.id, b));
  if (b?.action === "stop") return json(await stopLive(uid, b?.id));
  return json({ error: "Unknown action." }, 400);
}
