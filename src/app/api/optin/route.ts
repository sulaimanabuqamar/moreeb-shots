import { newCode } from "@/lib/codes";
import { json, putOnce } from "@/lib/store";

// The driver agreed on the consent screen, for themselves and everyone in their car.
// We store the code and the time. No name, phone, email or plate.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.consent !== true) return json({ error: "Consent is required." }, 400);
  for (let i = 0; i < 6; i++) {
    const code = newCode();
    const ok = await putOnce(`codes/${code}.json`, {
      code,
      consentAt: new Date().toISOString(),
      consentVersion: 3, // v3: no blur; the driver agrees for everyone in the car
    }).catch(() => false);
    if (ok) return json({ code });
  }
  return json({ error: "Could not create a code. Please try again." }, 500);
}
