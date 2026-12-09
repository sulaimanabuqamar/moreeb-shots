import { normalizeCode } from "@/lib/codes";
import { choicesFor, json } from "@/lib/store";

// Photographer check: does this claim code have consent on record, and what did the driver choose?
export async function GET(req: Request) {
  const code = normalizeCode(new URL(req.url).searchParams.get("code") ?? "");
  if (!code) return json({ exists: false, error: "Not a valid code (format MS-XXXX)." });
  const c = await choicesFor(code);
  if (!c) return json({ code, exists: false });
  return json({ code, exists: true, ...c });
}
