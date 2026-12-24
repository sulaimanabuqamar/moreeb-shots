import { addCar, bookingOf, bookingsOf, cancelBooking, createBooking } from "@/lib/bookings";
import { json } from "@/lib/store";
import { codesIn, signedUp } from "@/lib/users";

// A driver's bookings: now, later today, or any day in the next 180.
// GET  ?uid&codes                                        all of them (codes = saved on the phone by the old app)
// GET  ?uid&b=12                                         one, with what is happening
// POST { action: "create", uid, day, part, spot, car, internal }   car = { colour, model, plate, removeOthers, consent, agreedAt }
// POST { action: "cancel", uid, id }
// POST { action: "car", uid, id, car }                   add the plate and the agreement to a booking from the old app
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const uid = q.get("uid") ?? "";
  if (!(await signedUp(uid))) return json({ error: "Sign up first." }, 401);
  const codes = codesIn(q.get("codes")), b = q.get("b");
  if (b === null) return json({ bookings: await bookingsOf(uid, codes) });
  const booking = await bookingOf(uid, b, codes);
  return booking ? json({ booking }) : json({ error: "We couldn't find this booking." }, 404);
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const uid = String(b?.uid ?? "");
  if (!(await signedUp(uid))) return json({ error: "Sign up first." }, 401);
  const r =
    b?.action === "create" ? await createBooking(uid, { day: b?.day, part: b?.part, spot: b?.spot, car: b?.car, internal: b?.internal === true })
    : b?.action === "cancel" ? await cancelBooking(uid, b?.id)
    : b?.action === "car" ? await addCar(uid, b?.id, b?.car ?? {})
    : { error: "Unknown action." };
  return json(r, "error" in r ? 400 : 200);
}
