"use client";
import BetaGate from "@/components/BetaGate";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isInternal, track, uid } from "@/lib/beta";
import { addDays, dayLabel, dubaiToday, nextWeekendDays } from "@/lib/days";
import { Alert, DoneMark, FieldRow, Page, Row, Section, Segmented } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { DEFAULT_SPOT, isSpot, spotOf, type SpotId } from "@/lib/spots";

type Booking = { id: number; climbOn: string; part: string; colour: string; model: string; status: string; photographer: string | null; spot?: string };
const PARTS = ["Morning", "Afternoon", "Sunset"] as const;
// The day and time already picked are kept while the driver goes to choose a spot.
let draft: { day: string; other: string; part: (typeof PARTS)[number] | null } = { day: "", other: "", part: null };

// Book a climb for a future day: the next 4 weekends, or any other day. Photographers on duty can accept it ahead.
function Book() {
  const t = useT();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [spot, setSpot] = useState<SpotId>(DEFAULT_SPOT);
  const [day, setDay] = useState("");
  const [other, setOther] = useState("");
  const [part, setPart] = useState<(typeof PARTS)[number] | null>(null);
  const [colour, setColour] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const weekends = useMemo(() => nextWeekendDays(4), []);

  const load = useCallback(async () => {
    const j = await fetch(`/api/book?uid=${uid()}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    setBookings(j?.bookings ?? []);
  }, []);

  useEffect(() => {
    load();
    const q = new URLSearchParams(window.location.search).get("spot");
    setSpot(isSpot(q) ? q : DEFAULT_SPOT);
    if (draft.day) setDay(draft.day);
    if (draft.other) setOther(draft.other);
    if (draft.part) setPart(draft.part);
    try {
      const car = JSON.parse(localStorage.getItem("ms_car") || "null");
      if (car?.colour) setColour(car.colour);
      if (car?.model) setModel(car.model);
    } catch {}
    track("book_shown");
  }, [load]);

  const date = other || day;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const r = await fetch("/api/book", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "create", uid: uid(), date, part, colour, model, spot, internal: isInternal() }),
    }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy(false);
    if (!r?.ok) return setError(j?.error || "Couldn't book. Please try again.");
    try {
      localStorage.setItem("ms_car", JSON.stringify({ colour, model }));
    } catch {}
    const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
    track("climb_booked", { date, part, spot, weekend: wd === 6 || wd === 0, daysAhead: Math.round((Date.parse(date) - Date.parse(dubaiToday())) / 864e5) });
    setDone(j.booking);
    setDay("");
    setOther("");
    setPart(null);
    draft = { day: "", other: "", part: null };
    load();
  }

  async function cancel(id: number) {
    await fetch("/api/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "cancel", uid: uid(), id }) }).catch(() => null);
    track("climb_cancelled", { id });
    load();
  }

  return (
    <Page title="Book your next climb" tabs="driver">
      {done && (
        <Section footer="Photographers can see it now. On the day, get your code and tap Request a photographer.">
          <Row icon={<DoneMark />} label={`Booked: ${dayLabel(done.climbOn)}, ${done.part.toLowerCase()}`} sub={spotOf(done.spot).name} />
        </Section>
      )}

      <form onSubmit={submit} className="book-form mt-1">
        <Row className="book-where" label="Where" detail={spotOf(spot).name} href="/hotspots" onClick={() => (draft = { day, other, part })} />
        <div className="book-days mt-4 grid grid-cols-2 gap-2.5" role="group" aria-label={t("Weekends")}>
          {weekends.map((d) => (
            <button
              key={d}
              type="button"
              className="ios-choice"
              aria-pressed={day === d && !other}
              onClick={() => (setDay(d), setOther(""), track("tap", { label: "Book: weekend day", el: "button" }))}
            >
              {t(dayLabel(d, false))}
            </button>
          ))}
          <label htmlFor="other-day" className={`ios-choice ios-date col-span-2 ${other ? "picked" : ""}`}>
            <span>{other ? t(dayLabel(other, false)) : t("Another day")}</span>
            <input
              id="other-day"
              type="date"
              aria-label={t("Another day")}
              min={addDays(dubaiToday(), 1)}
              max={addDays(dubaiToday(), 180)}
              value={other}
              onChange={(e) => setOther(e.target.value)}
            />
          </label>
        </div>

        <div className="book-part mt-6">
          <Segmented fit label="Time of day" options={PARTS.map((p) => [p, p] as [(typeof PARTS)[number], string])} value={part} onChange={setPart} />
        </div>

        <div className="book-car mt-3 grid grid-cols-2 gap-5">
          <FieldRow label="Colour" id="b-colour" placeholder="White" autoComplete="off" value={colour} onChange={(e) => setColour(e.target.value)} />
          <FieldRow label="Model" id="b-model" placeholder="Land Cruiser" autoComplete="off" value={model} onChange={(e) => setModel(e.target.value)} />
        </div>

        {error && <p className="t-foot mt-3 text-alert">{t(error)}</p>}
        <div className="ios-cta mt-6">
        <button className="ios-btn" disabled={busy || !date || !part || !colour.trim() || !model.trim()}>
          {busy ? t("Booking") : date && part ? t(`Book ${dayLabel(date, false)}, ${part.toLowerCase()}`) : t("Book this climb")}
        </button>
        </div>
        <p className="t-foot mt-3 text-stone">{t("Photographers see the day, the time and your car's colour and model. Never your name or plate.")}</p>
      </form>

      {bookings && bookings.length > 0 && (
        <Section prominent header="Your booked climbs">
          {bookings.map((b) => (
            <Row
              key={b.id}
              label={`${dayLabel(b.climbOn)}, ${b.part.toLowerCase()}`}
              sub={
                <>
                  <span className="block">{t(spotOf(b.spot).name)}</span>
                  {t(b.photographer ? `${b.photographer} accepted` : "Waiting for a photographer")}
                </>
              }
              trailing={
                <button type="button" className="ios-plain destructive small shrink-0" onClick={() => setCancelling(b)}>
                  {t("Cancel")}
                </button>
              }
            />
          ))}
        </Section>
      )}

      {cancelling && (
        <Alert
          title="Cancel this climb?"
          message={`${dayLabel(cancelling.climbOn)}, ${cancelling.part.toLowerCase()}. Photographers will no longer see it.`}
          actions={[
            { label: "Keep", style: "cancel", onPress: () => setCancelling(null) },
            { label: "Cancel climb", style: "destructive", onPress: () => (cancel(cancelling.id), setCancelling(null)) },
          ]}
        />
      )}
    </Page>
  );
}

export default function GatedBook() {
  return (
    <BetaGate role="driver">
      <Book />
    </BetaGate>
  );
}
