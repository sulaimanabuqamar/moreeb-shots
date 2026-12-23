// Server only. "Photos are waiting" flag, so the erase job can run within minutes of an upload
// without listing the photo store when nothing is waiting (the photo store allows ~2,000 lists/writes a month).
import { createHmac, timingSafeEqual } from "node:crypto";
import { ensureSchema, sql } from "./db";

/** last = this photo was the last of the photographer's batch, so the erase job need not wait for more. */
export async function markPending(last = false) {
  await ensureSchema();
  await sql.query(
    `insert into beta_pending (id, pending_since, last_upload, batch_done) values (1, now(), now(), $1)
     on conflict (id) do update set pending_since = coalesce(beta_pending.pending_since, now()), last_upload = now(), batch_done = $1`,
    [last],
  );
}

/** The erase job proves itself with an HMAC of the photo store token, which both Vercel and GitHub already hold. */
export function workerTokenMatches(given: string) {
  const t = process.env.BLOB_READ_WRITE_TOKEN;
  if (!t || !given) return false;
  const want = createHmac("sha256", t).update("moreeb-worker-v1").digest("hex");
  return want.length === given.length && timingSafeEqual(Buffer.from(want), Buffer.from(given));
}
