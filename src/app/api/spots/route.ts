import { PID_RE } from "@/lib/codes";
import { UID_RE } from "@/lib/db";
import { exists, json } from "@/lib/store";
import { collected, coverage, setWorkSpots, workSpots } from "@/lib/workSpots";

// GET  ?uid=…            how many photographers cover each spot, and the spots this driver has collected
// GET  ?pid=P-XXXXXX     the spots this photographer ticked
// POST { pid, spots }    the photographer's choice
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const pid = q.get("pid") ?? "";
  if (pid) return PID_RE.test(pid) ? json({ spots: await workSpots(pid) }) : json({ error: "Bad request." }, 400);
  const uid = q.get("uid") ?? "";
  const [cover, mine] = await Promise.all([coverage(), UID_RE.test(uid) ? collected(uid) : []]);
  return json({ cover, collected: mine });
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const pid = String(b?.pid ?? "");
  if (!PID_RE.test(pid)) return json({ error: "Bad request." }, 400);
  if (!(await exists(`photographers/${pid}.json`))) return json({ error: "Unknown photographer code." }, 401);
  const r = await setWorkSpots(pid, b?.spots);
  return json(r, "error" in r ? 400 : 200);
}
