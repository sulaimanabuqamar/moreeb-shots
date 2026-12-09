import { newCode } from "@/lib/codes";
import { json, putOnce } from "@/lib/store";

// The driver agreed on the consent screen. We store the code, the time and their two optional choices.
// No name, phone, email or plate.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.consent !== true) return json({ error: "Consent is required." }, 400);
  const showFace = body?.showFace === true;
  const showPlate = body?.showPlate === true;
  for (let i = 0; i < 6; i++) {
    const code = newCode();
    const ok = await putOnce(`codes/${code}.json`, {
      code,
      consentAt: new Date().toISOString(),
      consentVersion: 2,
      showFace,
      showPlate,
    }).catch(() => false);
    if (ok) return json({ code, showFace, showPlate });
  }
  return json({ error: "Could not create a code. Please try again." }, 500);
}
