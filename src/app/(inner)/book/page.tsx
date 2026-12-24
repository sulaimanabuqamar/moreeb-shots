"use client";
import BetaGate from "@/components/BetaGate";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { call } from "@/lib/api";
import { isInternal, track, uid } from "@/lib/beta";
import { carForServer, carName, carReady, plateText, savedCar, type Car } from "@/lib/car";
import { PRICE_AED } from "@/lib/codes";
import { addDays, bestSlots, dayLabel, dubaiToday, nextWeekendDay, partOfDay, slotsLeft, type PartOfDay } from "@/lib/days";
import { keepDraft, takeDraft, type Draft } from "@/lib/draft";
import { Fresh, Page } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { DEFAULT_SPOT, isSpot, spotOf } from "@/lib/spots";
import { timeText, whenInside } from "@/lib/when";

const PARTS: PartOfDay[] = ["Morning", "Afternoon", "Evening"];
const spotHere = () => {
  const q = new URLSearchParams(window.location.search).get("spot");
  return isSpot(q) ? q : DEFAULT_SPOT;
};

// Book a photographer at one spot: now, or in a half-hour slot today or on another day. The car is asked for once, on its own page.
function Book() {
  const t = useT();
  const router = useRouter();
  const [spot] = useState(spotHere);
  const [car, setCar] = useState<Car>(savedCar);
  const [day, setDay] = useState(() => dubaiToday());
  const [part, setPart] = useState<string | null>("Now"); // "Now" or a slot: "16:30"
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [, tick] = useState(0); // times that pass while the page is open disappear

  const today = dubaiToday(), days = [today, addDays(today, 1), nextWeekendDay(today)];
  // Four buttons, like the days: today Now and the next slots, another day the ones with the best light here. The last one opens all of them.
  const slots = slotsLeft(day), first = day === today ? ["Now"] : [], room = 4 - first.length;
  const shown = [...first, ...(slots.length <= room ? slots : day === today ? slots.slice(0, 2) : bestSlots(day, spotOf(spot).light))];
  const more = first.length + slots.length > shown.length;
  const time = shown.length === 1 && !more ? shown[0] : part && (first.includes(part) || slots.includes(part)) ? part : null;

  async function send(d: Draft, c: Car) {
    setBusy(true);
    setError("");
    const r = await call<{ id: number; code: string }>("/api/bookings", { action: "create", uid: uid(), day: d.day, part: d.part, spot: d.spot, car: carForServer(c), internal: isInternal() });
    if (!r.ok) {
      setBusy(false);
      return setError(r.error!);
    }
    const ahead = Math.round((Date.parse(d.day) - Date.parse(dubaiToday())) / 864e5), wd = new Date(`${d.day}T00:00:00Z`).getUTCDay();
    track("code_created", { code: r.code, removeOthers: c.removeOthers, consent: true, consentVersion: 5 });
    track(ahead ? "climb_booked" : "request_created", { code: r.code, date: d.day, part: d.part, spot: d.spot, weekend: wd === 6 || wd === 0, daysAhead: ahead });
    router.replace(`/booking?b=${r.id}`); // takes the place of this page, so Back goes to the map
  }

  useEffect(() => {
    track("book_shown");
    const d = takeDraft(), c = savedCar();
    if (d?.spot === spot) {
      setDay(d.day);
      setPart(d.part);
      if (d.finish && carReady(c)) send(d, c); // back from Your car: the booking they already asked for
    }
    setCar(c);
    const id = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toCar(finish: boolean) {
    keepDraft({ spot, day, part: time, finish });
    router.push("/car");
  }
  function book() {
    if (!time) return;
    if (!carReady(car)) return toCar(true);
    send({ spot, day, part: time }, car);
  }

  return (
    <Page title={spotOf(spot).name} back>
      <div className="book-form">
        <h2 className="ios-section-header prominent">{t("Which day?")}</h2>
        <div className="grid grid-cols-2 gap-2.5" role="group" aria-label={t("Which day?")}>
          {days.map((d, i) => (
            <button key={d} type="button" className="ios-choice" aria-pressed={day === d} disabled={busy} onClick={() => (setDay(d), track("tap", { label: `Day: ${["today", "tomorrow", "weekend"][i]}`, el: "button" }))}>
              {t(i === 0 ? "Today" : i === 1 ? "Tomorrow" : dayLabel(d, false))}
            </button>
          ))}
          <label className={`ios-choice ios-date ${days.includes(day) ? "" : "picked"}`}>
            <span>{t(days.includes(day) ? "Pick a day" : dayLabel(day, false))}</span>
            <input type="date" aria-label={t("Pick a day")} min={today} max={addDays(today, 180)} value={days.includes(day) ? "" : day} disabled={busy} onChange={(e) => e.target.value && setDay(e.target.value)} />
          </label>
        </div>

        <h2 className="ios-section-header prominent">{t("What time?")}</h2>
        <div className={`grid gap-2.5 ${shown.length > 1 ? "grid-cols-2" : ""}`} role="group" aria-label={t("What time?")}>
          {shown.map((p) => (
            <button key={p} type="button" className="ios-choice" aria-pressed={time === p} disabled={busy} onClick={() => (setPart(p), track("tap", { label: `Time: ${p}`, el: "button" }))}>
              {t(p === "Now" ? "Now, I'm here" : timeText(p))}
            </button>
          ))}
          {more && (
            <label className={`ios-choice ios-date ${time && !shown.includes(time) ? "picked" : ""}`}>
              <span>{t(time && !shown.includes(time) ? timeText(time) : "Another time")}</span>
              <select aria-label={t("Another time")} value={time && !shown.includes(time) ? time : ""} disabled={busy} onChange={(e) => (setPart(e.target.value), track("tap", { label: `Time: ${e.target.value}`, el: "list" }))}>
                <option value="" disabled>
                  {t("Pick a time")}
                </option>
                {PARTS.filter((o) => slots.some((x) => partOfDay(x) === o)).map((o) => (
                  <optgroup key={o} label={t(o)}>
                    {slots.filter((x) => partOfDay(x) === o).map((x) => (
                      <option key={x} value={x}>
                        {t(timeText(x))}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          )}
        </div>

        {carReady(car) && (
          <>
            <h2 className="ios-section-header prominent">{t("Your car")}</h2>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="t-body font-semibold">{carName(car)}</p>
                <p className="t-sub text-stone">{plateText(t, car)}</p>
              </div>
              <button type="button" className="ios-choice !min-h-11 shrink-0 !px-[18px]" disabled={busy} onClick={() => toCar(false)}>
                {t("Change")}
              </button>
            </div>
          </>
        )}

        {error && <p className="t-foot mt-4 font-semibold text-alert">{t(error)}</p>}
        <div className="ios-cta low">
          <button type="button" className="ios-btn" disabled={busy || !time} onClick={book}>
            {busy ? t("Booking") : time === "Now" ? t("Book for now") : time ? t("Book {when}", { when: whenInside(t, day, time) }) : t("Pick a time")}
          </button>
        </div>
        <p className="t-foot mt-3 text-center text-stone">{t("Booking is free. You pay AED {price} for each photo you keep.", { price: PRICE_AED })}</p>
      </div>
    </Page>
  );
}

export default function GatedBook() {
  return (
    <BetaGate role="driver">
      <Fresh>
        <Book />
      </Fresh>
    </BetaGate>
  );
}
