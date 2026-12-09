import { PID_RE } from "@/lib/codes";
import { exists, json } from "@/lib/store";

export async function GET(req: Request) {
  const raw = (new URL(req.url).searchParams.get("pid") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const pid = raw.startsWith("P") && raw.length === 7 ? `P-${raw.slice(1)}` : `P-${raw}`;
  if (!PID_RE.test(pid)) return json({ exists: false });
  return json({ pid, exists: await exists(`photographers/${pid}.json`) });
}
