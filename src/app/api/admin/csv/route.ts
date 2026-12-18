import { isAdmin } from "@/lib/admin";
import { errorsList, feedbackList, timeline, usersList } from "@/lib/adminQueries";
import { consentLog, overview, requestsList, sessions } from "@/lib/adminStats";
import { ensureSchema } from "@/lib/db";

const PERSONAL = new Set(["name", "email", "photographer_name"]);

function cell(v: unknown) {
  if (v == null) return "";
  const s = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
  // Keep spreadsheet apps from running a cell as a formula.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function toCsv(rows: Record<string, unknown>[], anon: boolean) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]).filter((c) => !(anon && PERSONAL.has(c)));
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
}

// table = users | errors | feedback | timeline (with id) | sessions | consent | requests | overview-<section>. anon=1 removes names and emails.
export async function GET(req: Request) {
  if (!(await isAdmin())) return new Response("Password required.", { status: 401 });
  const q = new URL(req.url).searchParams;
  const all = q.get("internal") === "1";
  const anon = q.get("anon") === "1";
  const table = q.get("table") ?? "users";
  await ensureSchema();
  let rows: Record<string, unknown>[];
  if (table === "errors") rows = await errorsList(all);
  else if (table === "feedback") rows = await feedbackList(all);
  else if (table === "timeline") rows = (await timeline(String(q.get("id") ?? ""))).items;
  else if (table === "sessions") rows = await sessions(all);
  else if (table === "consent") rows = await consentLog(all);
  else if (table === "requests") rows = await requestsList(all);
  else if (table.startsWith("overview-")) {
    // One section of the overview, e.g. overview-days, overview-api, overview-screens.
    const o = (await overview(all)) as Record<string, unknown>;
    const v = o[table.slice(9)];
    rows = Array.isArray(v) ? (v as Record<string, unknown>[]) : v && typeof v === "object" ? [v as Record<string, unknown>] : [];
  }
  else rows = await usersList(all);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  return new Response(toCsv(rows, anon), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="moreeb-${table}${anon ? "-no-names" : ""}-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
