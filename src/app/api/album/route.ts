import { CODE_RE, PHOTO_ID_RE } from "@/lib/codes";
import { giveConsent, leaveAlbum, removeFromAlbum } from "@/lib/album";
import { json } from "@/lib/store";
import { signedUp } from "@/lib/users";

// The driver's album: bought photos kept across visits, with the day of each climb. They show on Photos (/api/photos).
// POST { action: "consent", uid, codes }       keep an album (adds everything already bought)
// POST { action: "remove", uid, code, id }     take one photo out (back to the 7-day rule)
// POST { action: "leave", uid }                stop keeping an album
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const uid = String(b?.uid ?? "");
  if (!(await signedUp(uid))) return json({ error: "Sign up first." }, 401);
  const action = String(b?.action ?? "");
  if (action === "consent") {
    const codes = Array.isArray(b?.codes) ? b.codes.map(String).filter((c: string) => CODE_RE.test(c)).slice(0, 10) : [];
    return json({ ok: true, added: await giveConsent(uid, codes) });
  }
  if (action === "remove") {
    const code = String(b?.code ?? ""), id = String(b?.id ?? "");
    if (!CODE_RE.test(code) || !PHOTO_ID_RE.test(id)) return json({ error: "Bad request." }, 400);
    return json({ ok: await removeFromAlbum(uid, code, id) });
  }
  if (action === "leave") return json({ ok: true, removed: await leaveAlbum(uid) });
  return json({ error: "Unknown action." }, 400);
}
