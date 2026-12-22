import { ensureSchema, sql } from "@/lib/db";
import { workerTokenMatches } from "@/lib/pending";
import { json } from "@/lib/store";

// The erase job asks for the colour and model the driver typed, for each code it is about to process.
// Used only when the plate can't be read: the job keeps a car by its description only if exactly one car fits.
// Only the erase job can ask (same HMAC proof as /api/pending).
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (!workerTokenMatches(String(b?.token ?? ""))) return json({ error: "Not allowed." }, 401);
  const codes = (Array.isArray(b?.codes) ? b.codes : []).map(String).filter((c: string) => /^MS-[A-Z0-9]{4}$/.test(c)).slice(0, 200);
  if (!codes.length) return json({ cars: {} });
  await ensureSchema();
  const rows = (await sql.query(`select code, colour, model from ms_requests where code = any($1::text[])`, [codes])) as {
    code: string;
    colour: string;
    model: string;
  }[];
  const cars: Record<string, { colour: string; model: string }> = {};
  for (const r of rows) cars[r.code] = { colour: r.colour, model: r.model };
  return json({ cars });
}
