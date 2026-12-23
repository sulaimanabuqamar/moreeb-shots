import { ensureSchema, sql } from "@/lib/db";
import { workerTokenMatches } from "@/lib/pending";
import { json } from "@/lib/store";

// The erase job asks every few seconds whether photos are waiting. Answers from the database only (no photo-store call).
// quiet = seconds since the last photo arrived, so the job can wait for the rest of a batch before it starts.
// done = the last photo that arrived was the end of its batch: no need to wait.
export async function GET() {
  await ensureSchema();
  const [r] = (await sql.query(
    `select pending_since, batch_done, extract(epoch from now() - last_upload)::float as quiet from beta_pending where id = 1`,
  )) as { pending_since: Date | null; batch_done: boolean | null; quiet: number | null }[];
  return json({ pending: !!r?.pending_since, done: r?.batch_done === true, quiet: r?.quiet == null ? null : Math.max(0, Math.round(r.quiet)) });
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
