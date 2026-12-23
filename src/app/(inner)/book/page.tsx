"use client";
import BetaGate from "@/components/BetaGate";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isInternal, track, uid } from "@/lib/beta";
import { addDays, dayLabel, dubaiToday, nextWeekendDays } from "@/lib/days";
import { Alert, Page, Row, Section, Segmented } from "@/components/ios";
import { useT } from "@/lib/i18n";

type Booking = { id: number; climbOn: string; part: string; colour: string; model: string; status: string; photographer: string | null };
const PARTS = ["Morning", "Afternoon", "Sunset"] as const;

// Book a climb for a future day: weekends first, any day of the year. Photographers on duty can accept it ahead.
function Book() {
  const t = useT();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [day, setDay] = useState("");
  const [other, setOther] = useState("");
  const [part, setPart] = useState<(typeof PARTS)[number] | null>(null);
  const [colour, setColour] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const weekends = useMemo(() => nextWeekendDays(6), []);

  const load = useCallback(async () => {
    const j = await fetch(`/api/book?uid=${uid()}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    setBookings(j?.bookings ?? []);
  }, []);

  useEffect(() => {
    load();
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
      body: JSON.stringify({ action: "create", uid: uid(), date, part, colour, model, internal: isInternal() }),
    }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy(false);
    if (!r?.ok) return setError(j?.error || "Couldn't book. Please try again.");
    try {
      localStorage.setItem("ms_car", JSON.stringify({ colour, model }));
    } catch {}
    const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
    track("climb_booked", { date, part, weekend: wd === 6 || wd === 0, daysAhead: Math.round((Date.parse(date) - Date.parse(dubaiToday())) / 864e5) });
    setDone(j.booking);
    setDay("");
    setOther("");
    setPart(null);
    load();
  }

  async function cancel(id: number) {
    await fetch("/api/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "cancel", uid: uid(), id }) }).catch(() => null);
    track("climb_cancelled", { id });
    load();
  }

  return (
    <Page title="Book a climb" tabs="driver">
      <p className="ios-intro t-sub mt-1 px-1 text-stone">Tal Moreeb is there all year. Pick a day and a photographer will be waiting at the foot of the dune.</p>

      {done && (
        <Section footer="Photographers on duty can see it now. On the day, get your code and tap Request a photographer as usual.">
          <Row
            icon={<span className="flex size-6 items-center justify-center rounded-full bg-[var(--ms-green)] text-white">{"\u2713"}</span>}
            label={`Booked: ${dayLabel(done.climbOn)}, ${done.part.toLowerCase()}`}
          />
        </Section>
      )}

      <form onSubmit={submit}>
        <Section header="Weekends">
          {weekends.map((d) => (
            <Row
              key={d}
              label={dayLabel(d, false)}
              pressed={day === d && !other}
              checked={day === d && !other}
              onClick={() => (setDay(d), setOther(""), track("tap", { label: "Book: weekend day", el: "button" }))}
            />
          ))}
          <label htmlFor="other-day" className="ios-row">
            <span className="ios-field-label">{t("Another day")}</span>
            <span className="ios-date-wrap">
              <input
                id="other-day"
                type="date"
                className={other ? "ios-input" : "ios-input ios-date-empty"}
                min={addDays(dubaiToday(), 1)}
                max={addDays(dubaiToday(), 180)}
                value={other}
                onChange={(e) => setOther(e.target.value)}
              />
              {!other && <span className="ios-date-hint">{t("Pick a date")}</span>}
            </span>
          </label>
        </Section>

        <Section header="Time of day">
          <div className="ios-seg-row">
            <Segmented label="Time of day" options={PARTS.map((p) => [p, p] as [(typeof PARTS)[number], string])} value={part} onChange={setPart} />
          </div>
        </Section>

        <Section header="Your car" footer="Photographers see the day, the time and your car's colour and model. Never your name or plate.">
          <label htmlFor="b-colour" className="ios-row">
            <span className="ios-field-label">{t("Colour")}</span>
            <input id="b-colour" className="ios-input" placeholder={t("White")} value={colour} onChange={(e) => setColour(e.target.value)} />
          </label>
          <label htmlFor="b-model" className="ios-row">
            <span className="ios-field-label">{t("Model")}</span>
            <input id="b-model" className="ios-input" placeholder="Land Cruiser" value={model} onChange={(e) => setModel(e.target.value)} />
          </label>
        </Section>

        {error && <p className="t-foot mt-3 px-4 text-alert">{error}</p>}
        <button className="ios-btn mt-8" disabled={busy || !date || !part || !colour.trim() || !model.trim()}>
          {busy ? t("Booking") : date && part ? t(`Book ${dayLabel(date, false)}, ${part.toLowerCase()}`) : t("Book this climb")}
        </button>
      </form>

      {bookings && bookings.length > 0 && (
        <Section header="Your booked climbs">
          {bookings.map((b) => (
            <Row
              key={b.id}
              label={`${dayLabel(b.climbOn)}, ${b.part.toLowerCase()}`}
              sub={b.photographer ? `${b.photographer} accepted` : "Waiting for a photographer"}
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
