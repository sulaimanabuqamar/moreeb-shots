import { normalizeCode } from "@/lib/codes";
import { exists, json } from "@/lib/store";

// Photographer check: does this claim code have consent on record?
export async function GET(req: Request) {
  const code = normalizeCode(new URL(req.url).searchParams.get("code") ?? "");
  if (!code) return json({ exists: false, error: "Not a valid code (format MS-XXXX)." });
  return json({ code, exists: await exists(`codes/${code}.json`) });
}
