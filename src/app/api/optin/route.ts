import { newCode } from "@/lib/codes";
import { put } from "@vercel/blob";
import { json, putOnce } from "@/lib/store";

// The driver agreed on the consent screen, for themselves and everyone in their car.
// The consent record holds the code, the time and the driver's choice. The plate lives in its own record (below).
// A beta tester's name and email are kept separately, in the beta database, never with the code.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.consent !== true)
    return json({ error: "Consent is required." }, 400);
  // The plate is used only to recognise this car in the photos by the overnight job. It lives in its own record
  // that the store deletes after 3 days, and it is never used to look anything up.
  const removeOthers = body?.removeOthers !== false;
  const plate = String(body?.plate ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!/[0-9]/.test(plate) || plate.length < 2 || plate.length > 20)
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
