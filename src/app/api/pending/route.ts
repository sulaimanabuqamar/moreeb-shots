import { ensureSchema, sql } from "@/lib/db";
import { workerTokenMatches } from "@/lib/pending";
import { json } from "@/lib/store";

// The erase job asks every 20 s whether photos are waiting. Answers from the database only (no photo-store call).
export async function GET() {
  await ensureSchema();
  const [r] = (await sql.query(`select pending_since from beta_pending where id = 1`)) as { pending_since: Date | null }[];
  return json({ pending: !!r?.pending_since });
}

// After a run, the job clears the flag (unless a new photo arrived while it ran) and records how long it took.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (!workerTokenMatches(String(b?.token ?? ""))) return json({ error: "Not allowed." }, 401);
  const started = Date.parse(String(b?.started));
  if (!Number.isFinite(started)) return json({ error: "Bad request." }, 400);
  await ensureSchema();
  await sql.query(
    `update beta_pending set
       pending_since = case when $2 and last_upload <= $1::timestamptz then null else pending_since end,
       last_run_start = $1::timestamptz, last_run_end = now(), last_run_ok = $2, last_run_seconds = $3
     where id = 1`,
    [new Date(started).toISOString(), b?.ok === true, Number(b?.seconds) || null],
  );
  return json({ ok: true });
}
