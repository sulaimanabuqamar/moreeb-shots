import { json } from "@/lib/store";

export async function POST(req: Request) {
  const { pin } = await req.json().catch(() => ({ pin: "" }));
  const ok = !!process.env.PHOTOGRAPHER_PIN && pin === process.env.PHOTOGRAPHER_PIN;
  return json({ ok }, ok ? 200 : 401);
}
