import { ingestJobs, isAdmin } from "@/lib/admin";
import { errorsList, feedbackList, timeline, usersList } from "@/lib/adminQueries";
import { consentLog, overview, requestsList, sessions, userUse } from "@/lib/adminStats";
import { ensureSchema } from "@/lib/db";
import { json } from "@/lib/store";

export async function GET(req: Request) {
  if (!(await isAdmin())) return json({ error: "Password required." }, 401);
  const q = new URL(req.url).searchParams;
  const all = q.get("internal") === "1";
  await ensureSchema();
  await ingestJobs(q.get("ingest") === "1").catch((e) => console.log("ingest failed:", (e as Error).message));
  switch (q.get("view")) {
    case "errors":
      return json({ rows: await errorsList(all) });
    case "feedback":
      return json({ rows: await feedbackList(all) });
    case "user": {
      const id = String(q.get("id") ?? "");
      const [t, use, ss] = await Promise.all([timeline(id), userUse(id), sessions(true, id)]);
      return json({ ...t, use, sessions: ss });
    }
    case "overview":
      return json(await overview(all));
    case "sessions":
      return json({ rows: await sessions(all) });
    case "requests":
      return json({ rows: await requestsList(all) });
    case "consent":
      return json({ rows: await consentLog(all) });
    default:
      return json({ rows: await usersList(all) });
  }
}
