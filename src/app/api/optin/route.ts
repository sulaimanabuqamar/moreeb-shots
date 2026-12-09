import { newCode } from "@/lib/codes";
import { put } from "@vercel/blob";
import { json, putOnce } from "@/lib/store";

// The driver agreed on the consent screen, for themselves and everyone in their car.
// We store the code and the time. No name, phone, email or plate.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.consent !== true)
    return json({ error: "Consent is required." }, 400);
  // The plate is used only by the overnight job to recognise this car. It lives in its own record
  // that the store deletes after 3 days, and it is never used to look anything up.
  const removeOthers = body?.removeOthers !== false;
  const plate = String(body?.plate ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (
    removeOthers &&
    (!/[0-9]/.test(plate) || plate.length < 2 || plate.length > 20)
  )
    return json({ error: "Enter your number plate." }, 400);
  for (let i = 0; i < 6; i++) {
    const code = newCode();
    const ok = await putOnce(`codes/${code}.json`, {
      code,
      consentAt: new Date().toISOString(),
      consentVersion: 3, // v3: no blur; the driver agrees for everyone in the car
      removeOthers, // erase other cars overnight (the driver can untick it to keep friends' cars)
    }).catch(() => false);
    if (ok) {
      if (removeOthers)
        await put(`plates/${code}.json`, JSON.stringify({ plate }), {
          access: "private",
          contentType: "application/json",
          addRandomSuffix: false,
          ttlDays: 3,
        });
      return json({ code });
    }
  }
  return json({ error: "Could not create a code. Please try again." }, 500);
}
