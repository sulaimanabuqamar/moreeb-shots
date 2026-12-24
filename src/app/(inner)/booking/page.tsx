"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "@/lib/api";
import { track, uid } from "@/lib/beta";
import { isOpen } from "@/lib/bookingState";
import { asTitle, type Booking } from "@/lib/bookingWords";
import { carName } from "@/lib/car";
import { dubaiToday, minutesUntil } from "@/lib/days";
import { Alert, DoneMark, Fresh, Page, Row, Section } from "@/components/ios";
import ShareLocation from "@/components/ShareLocation";
import { useT } from "@/lib/i18n";
import { mine } from "@/lib/phone";
import { heldNote } from "@/lib/readiness";
import { spotOf } from "@/lib/spots";
import { and, people, whenWords } from "@/lib/when";

const NO_ANSWER_MS = 5 * 60 * 1000;
// The step each state has reached: Booked, coming, taking the photos, ready. The other states have no steps, only a sentence.
const REACHED: Partial<Record<Booking["state"], number>> = { finding: 0, booked: 0, coming: 1, taking: 2, preparing: 2, ready: 4 };

// One booking, from "Finding a photographer" to "Your photos are ready". Updates by itself every few seconds.
function OneBooking() {
  const t = useT();
  const router = useRouter();
  const [b, setB] = useState<Booking | null | undefined>(undefined); // null = there is no such booking
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const last = useRef("");

  const load = useCallback(async () => {
    const q = new URLSearchParams(window.location.search);
    const ref = q.get("b") || q.get("code"); // ?code: an old link
    if (!ref) return router.replace("/bookings");
    const r = await call<{ booking: Booking }>(`/api/bookings?${mine()}&b=${encodeURIComponent(ref)}`);
    if (r.booking) {
      setB(r.booking);
      if (last.current !== r.booking.state) track("booking_seen", { code: r.booking.code, step: (last.current = r.booking.state) });
    } else if (r.status === 404) setB(null);
    // With no connection the page keeps what it last knew.
  }, [router]);

  const waiting = !b || isOpen(b.state);
  useEffect(() => {
    load();
    const id = setInterval(load, waiting ? 4000 : 20000);
    return () => clearInterval(id);
  }, [load, waiting]);

  async function cancel() {
    setAsking(false);
    setBusy(true);
    const r = await call("/api/bookings", { action: "cancel", uid: uid(), id: b!.id });
    if (r.ok) {
      track("booking_cancelled", { code: b!.code, step: b!.state });
      return router.replace("/bookings");
    }
    setBusy(false);
    setError(r.error!);
    load();
  }

  if (b === undefined) return <Page title="Booking details" back large={false} tabs="driver">{null}</Page>;
  if (!b)
    return (
      <Page title="No booking here" back tabs="driver">
        <p className="t-body text-stone">{t("We couldn't find this booking on this phone.")}</p>
        <Link href="/bookings" className="ios-btn mt-6">
          {t("See my bookings")}
        </Link>
      </Page>
    );

  const spot = spotOf(b.spot), name = people(t, b.photographers), many = b.photographers.length > 1, at = REACHED[b.state];
  const later = b.day > dubaiToday(), ahead = minutesUntil(b.day, b.part); // minutes until its time
  const more = people(t, b.toCome); // photographers who haven't sent their photos yet
  const note =
    b.state === "finding" ? (later || ahead > 0 ? t("Photographers can see it now. Look here again before you drive out.") : Date.now() - Date.parse(b.askedAt) > NO_ANSWER_MS ? t("No photographer yet. Your booking stays open.") : t("The photographer's name shows here as soon as one accepts."))
    : b.state === "booked" ? t("You don't need to book again on the day.")
    : b.state === "coming" ? (ahead > 0 ? t("{name} will meet you {where}. Stay in your car.", { name, where: t(spot.where) }) : t("Stay in your car. {name} will look for your car and your plate.", { name }))
    : b.state === "taking" ? t("Your photos show here under a minute after they are sent.")
    : b.state === "preparing" ? t(b.photos === 1 ? "Your photo is being prepared. This usually takes under a minute, and this page updates by itself." : `Your ${b.photos} photos are being prepared. This usually takes under a minute, and this page updates by itself.`)
    : b.state === "ready" ? [t(heldNote(b.ready, b.held)), more && t("{name} can still add photos.", { name: more })].filter(Boolean).join(" ")
    : b.state === "not-found" ? t(heldNote(0, b.held))
    : b.state === "gone" ? t("Photos nobody buys are deleted after 24 hours.")
    : b.state === "needs-car" ? t("The photographer needs your plate to find you.")
    : b.state === "passed" && b.unanswered ? t("Nobody was free at that time. Try another one.")
    : "";
  const steps = ["Booked", !name ? "A photographer is coming to you" : many ? t("{name} are coming to you", { name }) : t("{name} is coming to you", { name }), "Taking your photos", "Your photos are ready"];

  return (
    <Page title={asTitle(t, b)} sub={`${and(t, whenWords(t, b.day, b.part), t(spot.name))}. ${carName(b) ? `${carName(b)}.` : ""}`} back tabs="driver">
      {at !== undefined && (
        <Section className="steps !mt-4">
          {steps.map((s, i) => (
            <Row
              key={i}
              icon={
                i < at ? <DoneMark /> : <span className={`ios-step ${i === at ? "now" : ""}`} aria-hidden="true">{i + 1}</span>
              }
              label={<span className={i === at ? "font-bold" : i < at ? "" : "text-stone"}>{t(s)}</span>}
            />
          ))}
        </Section>
      )}
      {note && <p className={at === undefined ? "t-body mt-3" : "t-foot mt-3 text-stone"}>{note}</p>}
      <ShareLocation id={b.id} until={b.sharing} name={name} main={ahead <= 60} offer={b.state === "coming" || b.state === "taking"} />
      {b.state === "ready" && (
        <div className="ios-cta mt-7">
          <Link href={`/photos?b=${b.id}`} className="ios-btn">
            {t("See my photos")}
          </Link>
        </div>
      )}
      {b.state === "needs-car" && (
        <Link href={`/car?b=${b.id}`} className="ios-btn mt-7">
          {t("Add my car")}
        </Link>
      )}
      {["not-found", "gone", "passed", "cancelled"].includes(b.state) && (
        <Link href={`/book?spot=${spot.id}`} className="ios-btn mt-7">
          {t("Book again")}
        </Link>
      )}
      {b.cancel && (
        <button type="button" className={`btn-outline ${b.state === "needs-car" ? "mt-3" : "mt-7"}`} disabled={busy} onClick={() => setAsking(true)}>
          {t("Cancel this booking")}
        </button>
      )}
      {error && <p className="t-foot mt-3 font-semibold text-alert">{t(error)}</p>}
      {asking && (
        <Alert
          title="Cancel this booking?"
          message={name ? t("{name} won't come.", { name }) : "Photographers won't see it any more."}
          actions={[
            { label: "Keep", style: "cancel", onPress: () => setAsking(false) },
            { label: "Cancel booking", style: "destructive", onPress: cancel },
          ]}
        />
      )}
    </Page>
  );
}

export default function GatedBooking() {
  return (
    <BetaGate role="driver">
      <Fresh>
        <OneBooking />
      </Fresh>
    </BetaGate>
  );
}
