import { ingestJobs, isAdmin } from "@/lib/admin";
import { errorsList, feedbackList, timeline, usersList } from "@/lib/adminQueries";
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
    case "user":
      return json(await timeline(String(q.get("id") ?? "")));
    default:
      return json({ rows: await usersList(all) });
  }
}
