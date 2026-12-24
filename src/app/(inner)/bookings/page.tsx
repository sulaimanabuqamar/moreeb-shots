"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useEffect, useState } from "react";
import { call } from "@/lib/api";
import { track } from "@/lib/beta";
import { isOpen } from "@/lib/bookingState";
import { inList, type Booking } from "@/lib/bookingWords";
import { PARTS } from "@/lib/days";
import { mine } from "@/lib/phone";
import { Page, Row, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { spotOf } from "@/lib/spots";
import { and, dayWord, whenWords } from "@/lib/when";

const TIMES = ["Now", ...PARTS] as string[];
const soonest = (a: Booking, b: Booking) => a.day.localeCompare(b.day) || TIMES.indexOf(a.part) - TIMES.indexOf(b.part) || b.id - a.id;

// Every booking of this driver: the open ones first, then the ones that are done. A tap opens one.
function Bookings() {
  const t = useT();
  const [list, setList] = useState<Booking[] | null>(null);
  const [error, setError] = useState("");
  const open = (list ?? []).filter((b) => isOpen(b.state)).sort(soonest);
  const done = (list ?? []).filter((b) => !isOpen(b.state));

  useEffect(() => {
    track("bookings_shown");
    let here = true;
    const load = async () => {
      const r = await call<{ bookings: Booking[] }>(`/api/bookings?${mine()}`);
      if (!here) return;
      if (r.bookings) setList(r.bookings);
      setError(r.ok ? "" : r.error!);
    };
    load();
    const id = setInterval(load, 8000);
    return () => {
      here = false;
      clearInterval(id);
    };
  }, []);

  const row = (b: Booking) => {
    // "Today, Tal Moreeb" for one asked for on the spot, "Sat 26 Dec, sunset" and the place below it for one at a time of day.
    const place = t(spotOf(b.spot).name), timed = isOpen(b.state) && b.part !== "Now";
    return (
      <Row
        key={b.id}
        href={`/booking?b=${b.id}`}
        label={<span className="font-bold">{timed ? whenWords(t, b.day, b.part) : and(t, dayWord(t, b.day), place)}</span>}
        sub={
          <>
            {timed && <span className="block">{place}</span>}
            {inList(t, b)}
          </>
        }
      />
    );
  };

  return (
    <Page title="Bookings" tabs="driver">
      {error && !list && <p className="t-body mt-2 text-alert">{t(error)}</p>}
      {list?.length === 0 && (
        <>
          <p className="t-body text-stone">{t("You have no bookings yet.")}</p>
          <Link href="/driver" className="ios-btn mt-6">
            {t("Pick a place")}
          </Link>
        </>
      )}
      {open.length > 0 && <Section className="!mt-3">{open.map(row)}</Section>}
      {done.length > 0 && (
        <Section prominent header="Done" className={open.length ? "" : "!mt-3"}>
          {done.map(row)}
        </Section>
      )}
    </Page>
  );
}

export default function GatedBookings() {
  return (
    <BetaGate role="driver">
      <Bookings />
    </BetaGate>
  );
}
