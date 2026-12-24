"use client";
import BetaGate from "@/components/BetaGate";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call } from "@/lib/api";
import { track, uid } from "@/lib/beta";
import { carForServer, saveCar, savedCar } from "@/lib/car";
import { PLACES, cleanCode, cleanNumber, startsWithNumber } from "@/lib/plate";
import { FieldRow, Fresh, Page, Row, Section, SelectRow, Switch, Tick } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { goBack } from "@/lib/nav";

// The driver's car, plate and agreement: filled in once, before the first booking, and kept on this phone.
// ?b=12 adds them to a booking made in the old app, which only asked for the plate on the day.
function YourCar() {
  const t = useT();
  const router = useRouter();
  const [c, setC] = useState(savedCar);
  const [agree, setAgree] = useState(!!c.agreedAt);
  const [first] = useState(!c.agreedAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const digits = startsWithNumber(c.place);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const car = { ...c, colour: c.colour.trim(), model: c.model.trim(), agreedAt: c.agreedAt || new Date().toISOString() };
    saveCar(car);
    track("car_saved", { removeOthers: car.removeOthers });
    const b = new URLSearchParams(window.location.search).get("b");
    if (b) {
      setBusy(true);
      const r = await call<{ id: number; code: string }>("/api/bookings", { action: "car", uid: uid(), id: b, car: carForServer(car) });
      if (!r.ok) {
        setBusy(false);
        return setError(r.error!);
      }
      track("code_created", { code: r.code, removeOthers: car.removeOthers, consent: true, consentVersion: 5 });
    }
    goBack(router);
  }

  return (
    <Page title="Your car" sub={first ? "You only do this once." : undefined} back>
      <form onSubmit={save} className="mt-4">
        <div className="grid grid-cols-2 gap-5">
          <FieldRow label="Colour" id="car-colour" autoComplete="off" value={c.colour} onChange={(e) => setC({ ...c, colour: e.target.value })} />
          <FieldRow label="Model" id="car-model" autoComplete="off" value={c.model} onChange={(e) => setC({ ...c, model: e.target.value })} />
        </div>
        <div className={`plate-fields mt-2 grid gap-4 ${digits ? "grid-cols-[116fr_92fr_102fr]" : "grid-cols-[146fr_68fr_103fr]"}`}>
          <SelectRow label="Plate from" id="plate-place" placeholder="Choose" options={PLACES} value={c.place} onChange={(place) => setC({ ...c, place })} />
          <FieldRow
            label={digits ? "First number" : "Letter"}
            id="plate-letter"
            inputMode={digits ? "numeric" : "text"}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={c.letters}
            onChange={(e) => setC({ ...c, letters: cleanCode(e.target.value) })}
          />
          <FieldRow label="Number" id="plate-number" inputMode="numeric" autoComplete="off" value={c.number} onChange={(e) => setC({ ...c, number: cleanNumber(e.target.value) })} />
        </div>
        <p className="t-foot mt-3 text-stone">{t("Only the photographer who takes your booking sees your plate.")}</p>
        <Section className="!mt-2">
          <Row label="Remove other cars from my photos">
            <Switch label="Remove other cars from my photos" on={c.removeOthers} onChange={(v) => (setC({ ...c, removeOthers: v }), track("consent_changed", { box: "remove other cars", checked: v }))} />
          </Row>
        </Section>
        <div className="mt-3">
          <Tick
            text="I agree to be photographed, with everyone in my car."
            checked={agree}
            onChange={(v) => (setAgree(v), setC({ ...c, agreedAt: v ? new Date().toISOString() : "" }), track("consent_changed", { box: "photo consent", checked: v }))}
          />
        </div>
        {error && <p className="t-foot mt-3 font-semibold text-alert">{t(error)}</p>}
        <div className="ios-cta low !mt-5">
          <button className="ios-btn" disabled={busy || !agree || !c.colour.trim() || !c.model.trim() || !c.place || !c.number}>
            {t(busy ? "Saving" : "Save my car")}
          </button>
        </div>
      </form>
    </Page>
  );
}

export default function GatedCar() {
  return (
    <BetaGate role="driver">
      <Fresh>
        <YourCar />
      </Fresh>
    </BetaGate>
  );
}
