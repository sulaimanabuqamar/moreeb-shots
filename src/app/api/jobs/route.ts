import { PID_RE } from "@/lib/codes";
import { acceptJob, jobOf, jobsFor, setDuty, startJob } from "@/lib/jobs";
import { exists, json } from "@/lib/store";

// A photographer's jobs.
// GET  ?pid&uid              on duty or not, new jobs, theirs, and the ones finished today
// GET  ?pid&uid&job=12       one job they accepted, with the plate to look for and the car's live location while it is shared
// POST { action: "duty", pid, uid, on }
// POST { action: "accept", pid, uid, job }          up to three photographers; 409 when all places are taken, 404 when the job is gone
// POST { action: "open" | "uploading", pid, job }   the job page was opened, or photos are being sent
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const pid = q.get("pid") ?? "", uid = q.get("uid") ?? "", ref = q.get("job");
  if (!PID_RE.test(pid)) return json({ error: "Bad request." }, 400);
  if (ref === null) return json(await jobsFor(pid, uid));
  const job = await jobOf(pid, ref);
  return job ? json({ job }) : json({ error: "This job isn't yours." }, 404);
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const pid = String(b?.pid ?? ""), uid = String(b?.uid ?? ""), ref = String(b?.job ?? ""), action = String(b?.action ?? "");
  if (!PID_RE.test(pid)) return json({ error: "Bad request." }, 400);
  if (action === "duty") {
    if (!(await exists(`photographers/${pid}.json`))) return json({ error: "Sign up first." }, 401);
    return json(await setDuty(pid, uid, b?.on === true));
  }
  if (action === "accept") {
    const r = await acceptJob(pid, uid, ref);
    return "full" in r ? json({ error: "3 photographers already have this job." }, 409) : "gone" in r ? json({ error: "This job is no longer open." }, 404) : json(r, "error" in r ? 400 : 200);
  }
  if (action === "open" || action === "uploading") {
    const r = await startJob(pid, ref, action === "open" ? "shooting" : "uploading");
    return json(r, "error" in r ? 403 : 200);
  }
  return json({ error: "Unknown action." }, 400);
}
