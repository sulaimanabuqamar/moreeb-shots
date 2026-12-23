import { CODE_RE, PID_RE, normalizeCode } from "@/lib/codes";
import { UID_RE } from "@/lib/db";
import { accept, advance, createRequest, getRequest, photographerView, plateFor, setDuty } from "@/lib/requests";
import { choicesFor, exists, json } from "@/lib/store";
import { acceptBooking } from "@/lib/bookings";

// GET ?code=MS-XXXX  the driver's request and its progress
// GET ?pid=P-XXXXXX  a photographer's duty status, their accepted requests and (on duty) the open ones
// GET ?pid=P-XXXXXX&plate=MS-XXXX  the plate of a driver this photographer accepted (to find the car), else 404
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const pid = q.get("pid") ?? "";
  if (pid) {
    if (!PID_RE.test(pid)) return json({ error: "Bad request." }, 400);
    const forCode = normalizeCode(q.get("plate") ?? "");
    if (forCode) {
      const plate = await plateFor(forCode, pid);
      return plate ? json({ plate }) : json({ error: "Not your driver." }, 404);
    }
    return json(await photographerView(pid));
  }
  const code = normalizeCode(q.get("code") ?? "");
  if (!code) return json({ error: "Not a valid code." }, 400);
  return json({ request: await getRequest(code) });
}

// POST { action: "create", code, colour, model, spot?, uid?, internal? }     driver, from the car
// POST { action: "duty", pid, name, on }                              photographer on/off duty
// POST { action: "accept" | "shooting" | "uploading" | "done", code, pid }  photographer
// POST { action: "accept-booking", id, pid }                         photographer, a climb booked ahead
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const action = String(b?.action ?? "");
  if (action === "create") {
    const code = normalizeCode(String(b?.code ?? ""));
    if (!code) return json({ error: "Not a valid code." }, 400);
    if (!(await choicesFor(code))) return json({ error: "No consent on record for this code." }, 404);
    const uid = UID_RE.test(String(b?.uid ?? "")) ? String(b.uid) : null;
    const r = await createRequest(code, b?.colour, b?.model, uid, b?.internal === true, b?.spot);
    return json(r, "error" in r ? 400 : 200);
  }
  const pid = String(b?.pid ?? "");
  if (!PID_RE.test(pid)) return json({ error: "Bad request." }, 400);
  if (action === "duty") {
    if (!(await exists(`photographers/${pid}.json`))) return json({ error: "Unknown photographer code." }, 401);
    const r = await setDuty(pid, b?.name, b?.on === true);
    return json(r, "error" in r ? 400 : 200);
  }
  if (action === "accept-booking") {
    const r = await acceptBooking(b?.id, pid);
    return json(r, "error" in r ? 400 : r.taken ? 409 : 200);
  }
  const code = String(b?.code ?? "");
  if (!CODE_RE.test(code)) return json({ error: "Bad request." }, 400);
  if (action === "accept") {
    const r = await accept(code, pid);
    return json(r, "error" in r ? 400 : r.taken ? 409 : 200);
  }
  if (action === "shooting" || action === "uploading" || action === "done") {
    const r = await advance(code, pid, action);
    return json(r, "error" in r ? 403 : 200);
  }
  return json({ error: "Unknown action." }, 400);
}
