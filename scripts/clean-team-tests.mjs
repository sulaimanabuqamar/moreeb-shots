// Removes what the test accounts in out/team-accounts.jsonl left behind: bookings, photos, plates, agreements, sales. Team tests only:
// it stops if one of them is not a team account. Usage: node --env-file=.env.local scripts/clean-team-tests.mjs
import { neon } from "@neondatabase/serverless";
import { del, list } from "@vercel/blob";
import { existsSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { OUT } from "./phones.mjs";
const file = join(OUT, "team-accounts.jsonl");
if (!existsSync(file)) { console.log("nothing to clean"); process.exit(0); }
const A = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const sql = neon(process.env.DATABASE_URL);
const uids = [...new Set(A.map((a) => a.uid).filter(Boolean))], pids = [...new Set(A.map((a) => a.pid).filter(Boolean))];
const notTeam = await sql.query(`select count(*)::int as n from beta_users where id = any($1::text[]) and not internal`, [uids]);
if (notTeam[0].n) throw new Error("an account in the list is not a team test account: nothing removed");
const codes = (await sql.query(`select code from ms_bookings where user_id = any($1::text[]) and code is not null union select value from beta_links where kind = 'code' and user_id = any($1::text[])`, [uids])).map((r) => r.code);
let blobs = 0;
for (const c of codes) {
  const all = [];
  for (const p of [`codes/${c}`, `plates/${c}`, `plates-later/${c}`, `claims/${c}`, `img/${c}/`, `sold/${c}/`, `uploads/${c}/`]) all.push(...(await list({ prefix: p })).blobs.map((b) => b.pathname));
  if (all.length) await del(all);
  blobs += all.length;
}
for (const p of pids) { const u = (await list({ prefix: `unsorted/${p}/` })).blobs.map((b) => b.pathname); await del([`photographers/${p}.json`, ...u]); blobs += 1 + u.length; }
const n = {};
for (const [t, q, v] of [
  ["photographers on jobs", `delete from ms_takers where code = any($1::text[]) or pid = any($2::text[]) returning 1`, [codes, pids]],
  ["live locations", `delete from ms_live where code = any($1::text[]) returning 1`, [codes]],
  ["requests", `delete from ms_requests where code = any($1::text[]) or accepted_pid = any($2::text[]) returning 1`, [codes, pids]],
  ["bookings", `delete from ms_bookings where user_id = any($1::text[]) returning 1`, [uids]],
  ["sales", `delete from ms_sales where code = any($1::text[]) and internal returning 1`, [codes]],
  ["album", `delete from ms_album where user_id = any($1::text[]) returning 1`, [uids]],
  ["album consent", `delete from ms_album_consent where user_id = any($1::text[]) returning 1`, [uids]],
  ["shares", `delete from ms_shares where code = any($1::text[]) returning 1`, [codes]],
  ["duty", `delete from ms_duty where pid = any($1::text[]) returning 1`, [pids]],
  ["work spots", `delete from ms_work_spots where pid = any($1::text[]) returning 1`, [pids]],
]) n[t] = (await sql.query(q, v)).length;
console.log(`cleaned ${uids.length} accounts, ${codes.length} codes, ${blobs} files`, JSON.stringify(n));
renameSync(file, file.replace(".jsonl", `-${Date.now()}.done`));
