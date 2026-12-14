// npm run proof — writes docs/testing.md and docs/testing-anonymous.csv from the beta database.
// One row per tester outside the team: no names, no emails, no plates, no codes.
// Team devices (opened with ?t=internal) are left out. For a dry run on team data: npm run proof -- --include-team --out /tmp
import { neon } from "@neondatabase/serverless";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const TEAM = args.includes("--include-team");
const OUT = args.includes("--out") ? args[args.indexOf("--out") + 1] : "docs";
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Run from the repo with .env.local present (npx vercel env pull .env.local).");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL);

// The same text clean-up the app applies before storing (emails, long numbers), plus claim codes and anything that looks like a plate.
const scrub = (s) =>
  s == null
    ? ""
    : String(s)
        .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, "[email]")
        .replace(/\b(?:MS|P)-[A-Z0-9]{4,6}\b/gi, "[code]")
        .replace(/\b\d{6,}\b/g, "[number]")
        .replace(/\b(?:[A-Z]{1,3}[\s-]?)?\d{1,5}[\s-]?(?:[A-Z]{1,2}\b)?/g, (m) => (/\d{3,}/.test(m) && /[A-Z]/.test(m) ? "[plate]" : m))
        .replace(/\s+/g, " ")
        .trim();

const users = await sql.query(
  `select u.id, u.signed_up_at, u.roles from beta_users u
   where $1 or (not u.internal and not exists (select 1 from beta_events e where e.user_id = u.id and e.internal))
   order by u.signed_up_at`,
  [TEAM],
);

const HOW = { plate: "car found by plate", look: "car found by look", "only vehicle": "only car in the photo", "driver kept other cars": "driver chose to keep other cars", "drone, plate": "drone shot, car found by plate" };
const STEPS = ["Signed up", "Got a code", "Photos uploaded", "Photo processed", "Saw their photos", "Bought (demo)", "Downloaded"];
const rows = [];
for (const [i, u] of users.entries()) {
  const id = u.id;
  const [ev, codes, fb, errs] = await Promise.all([
    sql.query(`select name, at, details from beta_events where user_id = $1 order by at`, [id]),
    sql.query(`select value from beta_links where kind = 'code' and user_id = $1`, [id]),
    sql.query(`select kind, who, from_dhafra, rating, went_wrong, would_add, at from beta_feedback where user_id = $1 order by at`, [id]),
    sql.query(`select kind, message from beta_errors where user_id = $1`, [id]),
  ]);
  const has = (n) => ev.some((e) => e.name === n);
  const myCodes = codes.map((c) => c.value);
  const gotCode = has("code_created");
  const ups = myCodes.length
    ? await sql.query(`select at from beta_events where name = 'photo_uploaded' and details->>'code' = any($1) order by at limit 1`, [myCodes])
    : [];
  const results = myCodes.length
    ? await sql.query(
        `select distinct on (details->>'run', details->>'photo') details from beta_events
         where name = 'overnight_result' and details->>'code' = any($1) order by details->>'run', details->>'photo'`,
        [myCodes],
      )
    : [];
  const firstUpload = ups[0]?.at ? new Date(ups[0].at) : null;
  const seen = firstUpload && ev.find((e) => e.name === "gallery_loaded" && Number(e.details?.photos) > 0 && new Date(e.at) >= firstUpload);
  const secs = seen ? Math.round((new Date(seen.at) - firstUpload) / 1000) : null;
  const shot = has("photo_uploaded"); // took photos themselves (photographer side)
  const reached = [true, gotCode, !!firstUpload, results.some((r) => r.details.status === "ready"),
    ev.some((e) => e.name === "gallery_loaded" && Number(e.details?.photos) > 0), has("buy_confirmed"),
    has("photo_downloaded") || has("climb_card_made")];
  const furthest = reached.lastIndexOf(true);
  const erase = [...new Set(results.map(({ details: d }) =>
    d.status === "ready"
      ? `${HOW[d.how] ?? d.how}${Number(d.erased) > 0 ? `, ${d.erased} other car${d.erased > 1 ? "s" : ""} erased` : ""}`
      : d.status === "held" ? "held back (car not recognised)" : String(d.status)))].join("; ");
  const feedback = fb.filter((f) => f.kind === "feedback");
  const last = (k) => [...feedback].reverse().find((f) => f[k] != null && f[k] !== "")?.[k];
  const problems = fb.filter((f) => f.kind === "problem").map((f) => `Reported: ${scrub(f.went_wrong)}`);
  const dhafra = last("from_dhafra");
  rows.push({
    tester: `Tester ${i + 1}`,
    who: last("who") ?? "not answered",
    from_al_dhafra: dhafra == null ? "not answered" : dhafra ? "Yes" : "No",
    date: new Date(u.signed_up_at).toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" }),
    used_photographer_side: shot ? "Yes" : "No",
    steps_reached: `${furthest + 1} of ${STEPS.length}: ${STEPS[furthest]}`,
    upload_to_photo_seconds: secs ?? "",
    erase_result: erase,
    bought_demo: has("buy_confirmed") ? "Yes" : "No",
    rating: last("rating") ?? "",
    what_went_wrong: [scrub(last("went_wrong")), ...problems].filter(Boolean).join(" | "),
    what_they_would_add: scrub(last("would_add")),
    errors_hit: errs.length ? `${errs.length} (${[...new Set(errs.map((e) => e.kind))].join(", ")})` : "0",
    _reached: reached,
    _secs: secs,
    _err: errs.length,
  });
}

const cols = ["tester", "who", "from_al_dhafra", "date", "used_photographer_side", "steps_reached", "upload_to_photo_seconds", "erase_result", "bought_demo", "rating", "what_went_wrong", "what_they_would_add", "errors_hit"];
const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c] ?? "")).join(","))].join("\n") + "\n";

const n = rows.length;
const count = (f) => rows.filter(f).length;
const times = rows.map((r) => r._secs).filter((s) => s != null).sort((a, b) => a - b);
const median = times.length ? times[Math.floor((times.length - 1) / 2)] : null;
const ratings = rows.map((r) => Number(r.rating)).filter((x) => x > 0);
const whoCounts = {};
for (const r of rows) whoCounts[r.who] = (whoCounts[r.who] ?? 0) + 1;
const md = (s) => String(s ?? "").replace(/\|/g, "\\|");
const now = new Date().toLocaleString("en-GB", { timeZone: "Asia/Dubai", dateStyle: "medium", timeStyle: "short" });

const out = `# Testing with real people

${TEAM ? "**DRY RUN ON TEAM DATA. Not evidence. Team devices included.**\n\n" : ""}Generated ${now} (UAE time) by \`npm run proof\` from the live beta database.
Only people outside the team are counted: phones the team opened with \`?t=internal\` are left out.
No names, emails, number plates or codes appear here. "Steps reached" follows the driver's path; "used photographer side" says whether the tester also uploaded photos. Free text is shown as the tester wrote it, with emails, long numbers and anything that looks like a plate removed.

How a test works: one person on one phone gets a code with their plate, switches to the photographer side ("Take the photos myself"), uploads photos of their car, waits for the photo with other cars erased, then gives feedback, buys (demo, no money moves) and downloads. The guide they follow is [tester-guide-driver.png](tester-guide-driver.png).

## Totals

| | |
|---|---|
| Testers outside the team | ${n} |
| Who they are | ${Object.entries(whoCounts).map(([k, v]) => `${k}: ${v}`).join("; ") || "none yet"} |
| From Al Dhafra | ${count((r) => r.from_al_dhafra === "Yes")} yes, ${count((r) => r.from_al_dhafra === "No")} no, ${count((r) => r.from_al_dhafra === "not answered")} not answered |
${STEPS.map((s, k) => `| Reached "${s}" | ${count((r) => r._reached[k])} of ${n} |`).join("\n")}
| Upload to photo on screen | ${times.length ? `median ${median} s, fastest ${times[0]} s, slowest ${times.at(-1)} s (${times.length} testers)` : "none yet"} |
| Average rating | ${ratings.length ? `${(ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)} of 5 (${ratings.length} ratings)` : "none yet"} |
| Testers who hit an error | ${count((r) => r._err > 0)} |

## Each tester

${n ? `| ${cols.map((c) => c.replace(/_/g, " ")).join(" | ")} |
|${cols.map(() => "---").join("|")}|
${rows.map((r) => `| ${cols.map((c) => md(r[c])).join(" | ")} |`).join("\n")}` : "No testers outside the team yet."}

The same table is in [testing-anonymous.csv](testing-anonymous.csv).

## What we learned

_To fill in after the tests: what worked, what confused people, what we changed._
`;

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "testing.md"), out);
writeFileSync(join(OUT, "testing-anonymous.csv"), csv);
console.log(`${n} tester${n === 1 ? "" : "s"}${TEAM ? " (team included)" : ""} -> ${join(OUT, "testing.md")}, ${join(OUT, "testing-anonymous.csv")}`);
