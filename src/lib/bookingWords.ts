// What is happening with a driver's booking, in a few words. The same words on Bookings and on the booking's own page.
import type { BookingView } from "./bookings";
import type { T } from "./i18n";
import { readyTitle } from "./readiness";
import { people } from "./when";

export type Booking = BookingView;

/** On the list: "Hamdan is coming to you", "Hamdan and Noura are coming to you". */
export function inList(t: T, b: Booking): string {
  const name = people(t, b.photographers), many = b.photographers.length > 1;
  switch (b.state) {
    case "finding": return t("Waiting for a photographer");
    case "booked": return many ? t("{name} are booked", { name }) : t("{name} is booked", { name });
    case "coming": return many ? t("{name} are coming to you", { name }) : t("{name} is coming to you", { name });
    case "taking": return many ? t("{name} are taking your photos", { name }) : t("{name} is taking your photos", { name });
    case "preparing": return t("Getting your photos ready");
    case "ready": return t(readyTitle(b.ready, b.held));
    case "not-found": return t("We couldn't find your car");
    case "gone": return t("The photos were deleted");
    case "passed": return t(b.unanswered ? "No photographer accepted" : "No photos were taken");
    case "needs-car": return t("Add your car");
    default: return t("Cancelled");
  }
}

/** The title of its own page: "Hamdan is coming". */
export function asTitle(t: T, b: Booking): string {
  const name = people(t, b.photographers);
  switch (b.state) {
    case "finding": return t("Finding a photographer");
    case "coming": return b.photographers.length > 1 ? t("{name} are coming", { name }) : t("{name} is coming", { name });
    case "ready": return t("Your photos are ready");
    default: return inList(t, b);
  }
}
