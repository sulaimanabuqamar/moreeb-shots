"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isInternal, track, uid } from "@/lib/beta";
import { Disclosure, FieldRow, Page, Row, Section, Switch } from "@/components/ios";
import { useT } from "@/lib/i18n";

function rememberCode(code: string) {
  try {
    const list: string[] = JSON.parse(localStorage.getItem("ms_codes") || "[]");
    localStorage.setItem(
      "ms_codes",
      JSON.stringify([code, ...list.filter((c) => c !== code)].slice(0, 5)),
    );
  } catch {}
}

function GetCode() {
  const t = useT();
  const [agree, setAgree] = useState(false);
  const [plate, setPlate] = useState("");
  const [removeOthers, setRemoveOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [big, setBig] = useState(false);
  const [colour, setColour] = useState("");
  const [model, setModel] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");
  const router = useRouter();

  async function requestPhotographer() {
    if (!code) return;
    setAsking(true);
    setAskError("");
    try {
      const r = await fetch("/api/request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "create", code, colour, model, uid: uid(), internal: isInternal() }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Couldn't send the request. Please try again.");
      track("request_created", { code });
      router.push(`/driver/request?code=${code}`);
    } catch (e) {
      setAskError((e as Error).message);
      setAsking(false);
    }
  }

  useEffect(() => {
    document.body.style.overflow = big ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [big]);

  async function getCode() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/optin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          consent: true,
          removeOthers,
          plate,
        }),
      });
      const j = await r.json();
      if (!r.ok || !j.code)
        throw new Error(
          j.error || "Could not create a code. Please try again.",
        );
      rememberCode(j.code);
      track("code_created", { code: j.code, removeOthers, consent: true, consentVersion: 3 });
      setCode(j.code);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (code)
    return (
      <Page title="Your code" back>
        {big && (
          <button
            onClick={() => setBig(false)}
            aria-label={t("Close full screen code")}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black text-white"
          >
            <span className="mono-code text-[19vw] leading-none font-bold">{code}</span>
            <span className="t-foot mt-8 text-white/60">{t("Tap to close")}</span>
          </button>
        )}
        <div className="ios-group mt-2 px-4 py-5 text-center">
          <p className="mono-code text-[48px] leading-none font-bold whitespace-nowrap">{code}</p>
          <p className="t-sub mt-3 text-stone">{t("Keep this code: it's the only way to find your photos.")}</p>
          <button className="ios-plain small mt-1" onClick={() => (setBig(true), track("code_full_screen", { code }))}>
            {t("Show the code full screen")}
          </button>
        </div>

        <Section
          header="Ask for a photographer"
          footer="Stay in your car. Photographers on duty see your car's colour and model. Only the one who accepts sees your plate, to find your car."
        >
          <FieldRow label="Colour" id="colour" placeholder="White" autoComplete="off" value={colour} onChange={(e) => setColour(e.target.value)} />
          <FieldRow label="Model" id="model" placeholder="Land Cruiser" autoComplete="off" value={model} onChange={(e) => setModel(e.target.value)} />
        </Section>
        {askError && <p className="t-foot mt-3 px-4 text-alert">{t(askError)}</p>}
        <button className="ios-btn mt-6" disabled={!colour.trim() || !model.trim() || asking} onClick={requestPhotographer}>
          {asking ? t("Sending your request") : t("Request a photographer")}
        </button>

        <Section>
          <Row label="See my photos" href={`/c/${code}`} />
        </Section>

        <section className="ios-section">
          <Disclosure label="Test mode">
            <p className="t-foot text-stone">{t("For trying the app alone, with no photographer: you take the photos yourself on this phone.")}</p>
            <Link href={`/photographer?code=${code}`} className="ios-plain small -ml-1">
              {t("Test mode: take the photos myself")}
            </Link>
          </Disclosure>
        </section>
      </Page>
    );

  return (
    <Page title="Get a code" back>
      <Section footer="Used only to recognise your car in the photos. It is deleted after 3 days.">
        <FieldRow
          label="Plate"
          id="plate"
          code
          placeholder="DUBAI A 12345"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          value={plate}
          onChange={(e) => setPlate(e.target.value)}
        />
      </Section>
      <Section footer="Switch this off if you want your friends' cars in the shot.">
        <Row label="Remove other cars from my photos">
          <Switch
            label="Remove other cars from my photos"
            on={removeOthers}
            onChange={(v) => (setRemoveOthers(v), track("consent_changed", { box: "remove other cars", checked: v }))}
          />
        </Row>
      </Section>
      <Section footer={<Link href="/privacy">{t("Privacy")}</Link>}>
        <label className="ios-row cursor-pointer items-start">
          <span className="ios-row-main">{t("I agree to be photographed, for myself and everyone in my car. Photos are found only with my code.")}</span>
          <input
            type="checkbox"
            className="ios-check mt-0.5"
            checked={agree}
            onChange={(e) => (setAgree(e.target.checked), track("consent_changed", { box: "photo consent", checked: e.target.checked }))}
          />
        </label>
      </Section>
      {error && <p className="t-foot mt-3 px-4 text-alert">{t(error)}</p>}
      <button className="ios-btn mt-8" disabled={!agree || !/[0-9]/.test(plate) || busy} onClick={getCode}>
        {busy ? t("Creating your code") : t("Get my code")}
      </button>
    </Page>
  );
}

export default function GatedGetCode() {
  return (
    <BetaGate role="driver">
      <GetCode />
    </BetaGate>
  );
}
