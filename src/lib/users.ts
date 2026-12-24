// Server only. Who is asking: the random account id kept on the phone since sign-up.
import { UID_RE, ensureSchema, sql } from "./db";

export async function signedUp(uid: string) {
  if (!UID_RE.test(uid)) return false;
  await ensureSchema();
  return ((await sql.query(`select 1 from beta_users where id = $1`, [uid])) as unknown[]).length > 0;
}

/** Codes the old app saved on the phone, sent as ?codes=MS-7KQ2,MS-9PG7. */
export const codesIn = (v: string | null) => (v ?? "").split(",").filter((c) => /^MS-[A-Z0-9]{4}$/.test(c)).slice(0, 10);
