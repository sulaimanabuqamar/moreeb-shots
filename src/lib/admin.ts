// Server only. /admin is behind ADMIN_PASSWORD (set in Vercel and in the gitignored .env.local, never committed).
// The browser keeps a cookie holding an HMAC of a fixed label keyed with the password, never the password itself.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { del, list } from "@vercel/blob";
import { sql, scrub } from "./db";
import { readJson } from "./store";

export const ADMIN_COOKIE = "ms_admin";

export function adminToken(): string | null {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw || pw.length < 12) return null;
  return createHmac("sha256", pw).update("moreeb-shots-admin-v1").digest("hex");
}

export function passwordMatches(given: string): boolean {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw || pw.length < 12) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(pw).digest();
  return timingSafeEqual(a, b);
}

export async function isAdmin(): Promise<boolean> {
  const t = adminToken();
  const c = (await cookies()).get(ADMIN_COOKIE)?.value ?? "";
  if (!t || c.length !== t.length) return false;
  return timingSafeEqual(Buffer.from(c), Buffer.from(t));
}

type Usage = { model?: string; calls?: number; input_tokens?: number; output_tokens?: number; ms?: number };
type JobResult = { code?: string; id?: string; pid?: string; status?: string; how?: string; erased?: number; filed?: boolean; vehicles?: number; claude?: Usage | null };
type JobReport = { run?: string; url?: string; at?: string; failed?: boolean; step?: string; results?: JobResult[]; failures?: { code?: string; id?: string; message?: string }[] };

let lastIngest = 0;
/** Read the overnight job's reports (jobs/*.json in the photo store) into the beta tables, then delete them. */
export async function ingestJobs(force = false) {
  if (!force && Date.now() - lastIngest < 60_000) return;
  lastIngest = Date.now();
  const { blobs } = await list({ prefix: "jobs/", limit: 100 });
  for (const b of blobs) {
    const claimed = await sql.query(`insert into beta_jobs (pathname) values ($1) on conflict do nothing returning pathname`, [b.pathname]);
    if (!claimed.length) {
      await del(b.pathname).catch(() => {});
      continue;
    }
    const r = await readJson<JobReport>(b.pathname);
    if (!r) continue;
    const at = r.at && Number.isFinite(Date.parse(r.at)) ? r.at : new Date(b.uploadedAt).toISOString();
    const run = { run: r.run ?? null, url: r.url ?? null };
    const links = (await sql.query(`select kind, value, user_id from beta_links`)) as { kind: string; value: string; user_id: string }[];
    const who = (kind: string, value?: string) => links.find((l) => l.kind === kind && l.value === value)?.user_id ?? null;
    const rows: object[] = [];
    for (const x of r.results ?? []) {
      const d = { ...run, code: x.code ?? null, photo: x.id ?? null, pid: x.pid, status: x.status, how: x.how ?? null, erased: x.erased ?? null, drone: !!x.filed || !x.code, vehicles: x.vehicles ?? null, claude: x.claude ?? null };
      const driver = who("code", x.code);
      const photographer = who("pid", x.pid);
      if (x.code) rows.push({ user_id: driver, role: "driver", details: JSON.stringify(d) });
      if (photographer && photographer !== driver) rows.push({ user_id: photographer, role: "photographer", details: JSON.stringify(d) });
    }
    if (rows.length)
      await sql.query(
        `insert into beta_events (user_id, role, at, screen, name, details)
         select user_id, role, $2::timestamptz, 'overnight job', 'overnight_result', details::jsonb
         from json_to_recordset($1::json) as x(user_id text, role text, details text)`,
        [JSON.stringify(rows), at],
      );
    const errs: object[] = (r.failures ?? []).map((f) => ({
      user_id: who("code", f.code), kind: "job", message: scrub(`Photo ${f.id ?? "?"} for ${f.code ?? "?"}: ${f.message ?? "failed"}`, 1000),
    }));
    if (r.failed) errs.push({ user_id: null, kind: "job", message: scrub(`Overnight job failed${r.step ? " at " + r.step : ""}. Run ${r.run ?? "?"}.`, 1000) });
    if (errs.length)
      await sql.query(
        `insert into beta_errors (user_id, at, kind, message, screen, details)
         select user_id, $2::timestamptz, kind, message, 'overnight job', $3::jsonb
         from json_to_recordset($1::json) as x(user_id text, kind text, message text)`,
        [JSON.stringify(errs), at, JSON.stringify(run)],
      );
    await del(b.pathname).catch(() => {});
  }
}
