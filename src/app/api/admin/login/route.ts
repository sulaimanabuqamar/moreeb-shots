import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminToken, passwordMatches } from "@/lib/admin";
import { json } from "@/lib/store";

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const t = adminToken();
  if (!t || !passwordMatches(String(b?.password ?? ""))) {
    await new Promise((r) => setTimeout(r, 800));
    return json({ error: "Wrong password." }, 401);
  }
  (await cookies()).set(ADMIN_COOKIE, t, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 7 * 86400 });
  return json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(ADMIN_COOKIE);
  return json({ ok: true });
}
