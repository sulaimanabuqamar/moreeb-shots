"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isInternal, track, uid } from "@/lib/beta";
import { addDays, dayLabel, dubaiToday, nextWeekendDays } from "@/lib/days";

type Booking = { id: number; climbOn: string; part: string; colour: string; model: string; status: string; photographer: string | null };
const PARTS = ["Morning", "Afternoon", "Sunset"] as const;

// Book a climb for a future day: weekends first, any day of the year. Photographers on duty can accept it ahead.
function Book() {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [day, setDay] = useState("");
  const [other, setOther] = useState("");
  const [part, setPart] = useState<(typeof PARTS)[number] | null>(null);
  const [colour, setColour] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Booking | null>(null);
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
    <div>
      <h1 className="display text-[34px] leading-none">Book your next climb</h1>
      <p className="mt-4 text-[17px] leading-relaxed">Tal Moreeb is there all year. Pick a day and a photographer will be waiting at the foot of the dune.</p>

      {done && (
        <div className="mt-6 border-y border-line py-4">
          <p className="text-[19px] font-bold">
            Booked: {dayLabel(done.climbOn)}, {done.part.toLowerCase()}
          </p>
          <p className="mt-1 text-[15px] text-stone">
            Photographers on duty can see it now. On the day, get your code and tap Request a photographer as usual.
          </p>
        </div>
      )}

      <form onSubmit={submit} className="mt-8">
        <p className="text-[15px] text-stone">Weekends</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {weekends.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={day === d && !other}
              onClick={() => (setDay(d), setOther(""), track("tap", { label: "Book: weekend day", el: "button" }))}
              className={`min-h-12 rounded-2xl border px-3 py-2 text-[15px] font-semibold ${day === d && !other ? "border-char bg-char text-warm" : "border-char/15"}`}
            >
              {dayLabel(d, false)}
            </button>
          ))}
        </div>
        <label htmlFor="other-day" className="mt-5 block text-[15px] text-stone">
          Another day
        </label>
        <input
          id="other-day"
          type="date"
          className="input mt-2"
          min={addDays(dubaiToday(), 1)}
          max={addDays(dubaiToday(), 180)}
          value={other}
          onChange={(e) => setOther(e.target.value)}
        />

        <p className="mt-5 text-[15px] text-stone">Time of day</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {PARTS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={part === p}
              onClick={() => setPart(p)}
              className={`min-h-12 rounded-2xl border px-3 py-2 text-[15px] font-semibold ${part === p ? "border-char bg-char text-warm" : "border-char/15"}`}
            >
              {p}
            </button>
          ))}
        </div>

        <label htmlFor="b-colour" className="mt-5 block text-[15px] text-stone">
          Your car&apos;s colour
        </label>
        <input id="b-colour" className="input mt-2" placeholder="White" value={colour} onChange={(e) => setColour(e.target.value)} />
        <label htmlFor="b-model" className="mt-4 block text-[15px] text-stone">
          Model
        </label>
        <input id="b-model" className="input mt-2" placeholder="Land Cruiser" value={model} onChange={(e) => setModel(e.target.value)} />

        {error && <p className="mt-4 text-[15px] text-alert">{error}</p>}
        <button className="btn mt-6" disabled={busy || !date || !part || !colour.trim() || !model.trim()}>
          {busy ? "Booking" : date && part ? `Book ${dayLabel(date, false)}, ${part.toLowerCase()}` : "Book this climb"}
        </button>
        <p className="mt-3 text-[14px] text-stone">Photographers see the day, the time and your car&apos;s colour and model. Never your name or plate.</p>
      </form>

      {bookings && bookings.length > 0 && (
        <section className="mt-12">
          <h2 className="text-[19px] font-bold">Your booked climbs</h2>
          {bookings.map((b) => (
            <div key={b.id} className="mt-3 flex items-center justify-between gap-4 border-b border-line pb-3">
              <div className="min-w-0">
                <p className="text-[17px] font-semibold">
                  {dayLabel(b.climbOn)}, {b.part.toLowerCase()}
                </p>
                <p className="text-[15px] text-stone">{b.photographer ? `${b.photographer} accepted` : "Waiting for a photographer"}</p>
              </div>
              <button className="link shrink-0 text-[15px] text-stone" onClick={() => cancel(b.id)}>
                Cancel
              </button>
            </div>
          ))}
        </section>
      )}

      <Link href="/album" className="btn-outline mt-10">
        My album
      </Link>
    </div>
  );
}

export default function GatedBook() {
  return (
    <BetaGate role="driver">
      <Book />
    </BetaGate>
  );
}
