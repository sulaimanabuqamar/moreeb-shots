"use client";
import BetaGate from "@/components/BetaGate";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";
import { PLACES, cleanCode, cleanNumber, joinPlate } from "@/lib/plate";
import { FieldRow, Fresh, Page, Row, Section, SelectRow, Switch, Tick } from "@/components/ios";
import { useT } from "@/lib/i18n";

function rememberCode(code: string) {
  try {
    const list: string[] = JSON.parse(localStorage.getItem("ms_codes") || "[]");
    localStorage.setItem("ms_codes", JSON.stringify([code, ...list.filter((c) => c !== code)].slice(0, 5)));
  } catch {}
}

// The plate in three fields, one switch, one tick. The code then opens on its own page (/driver/code).
function GetCode() {
  const t = useT();
  const router = useRouter();
  const [agree, setAgree] = useState(false);
  const [place, setPlace] = useState("");
  const [letters, setLetters] = useState("");
  const [number, setNumber] = useState("");
  const [removeOthers, setRemoveOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const kept = localStorage.getItem("ms_place") || ""; // the emirate only, never the plate
      if (PLACES.some(([v]) => v === kept)) setPlace(kept);
    } catch {}
  }, []);

  async function getCode() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/optin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ consent: true, removeOthers, plate: joinPlate(place, letters, number) }),
      });
      const j = await r.json();
      if (!r.ok || !j.code) throw new Error(j.error || "Could not create a code. Please try again.");
      rememberCode(j.code);
      try {
        localStorage.setItem("ms_place", place);
      } catch {}
      track("code_created", { code: j.code, removeOthers, consent: true, consentVersion: 4 });
      router.replace(`/driver/code?code=${j.code}`); // replaces the form, so Back never lands on an empty one
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Page title="Get a code" back>
      <Section prominent plain header="Your number plate" footer="Used only to find your car. Deleted after 3 days.">
        <div className="grid grid-cols-[146fr_68fr_103fr] gap-4">
          <SelectRow label="Emirate" id="plate-place" placeholder="Choose" options={PLACES} value={place} onChange={setPlace} />
          <FieldRow
            label="Code"
            id="plate-code"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={letters}
            onChange={(e) => setLetters(cleanCode(e.target.value))}
          />
          <FieldRow label="Number" id="plate-number" inputMode="numeric" autoComplete="off" value={number} onChange={(e) => setNumber(cleanNumber(e.target.value))} />
        </div>
      </Section>
      <Section className="!mt-3">
        <Row label="Remove other cars from my photos">
          <Switch
            label="Remove other cars from my photos"
            on={removeOthers}
            onChange={(v) => (setRemoveOthers(v), track("consent_changed", { box: "remove other cars", checked: v }))}
          />
        </Row>
      </Section>
      <div className="mt-4">
        <Tick
          text="I agree to be photographed, with everyone in my car."
          checked={agree}
          onChange={(v) => (setAgree(v), track("consent_changed", { box: "photo consent", checked: v }))}
        />
      </div>
      {error && <p className="t-foot mt-3 text-alert">{t(error)}</p>}
      <button className="ios-btn mt-4" disabled={!agree || !place || !number || busy} onClick={getCode}>
        {busy ? t("Creating your code") : t("Get my code")}
      </button>
    </Page>
  );
}

export default function GatedGetCode() {
  return (
    <BetaGate role="driver">
      <Fresh>
        <GetCode />
      </Fresh>
    </BetaGate>
  );
}
