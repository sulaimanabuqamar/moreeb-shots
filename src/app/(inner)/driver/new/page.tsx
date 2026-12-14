"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";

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
  const [agree, setAgree] = useState(false);
  const [plate, setPlate] = useState("");
  const [removeOthers, setRemoveOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [big, setBig] = useState(false);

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
      <div>
        {big && (
          <button
            onClick={() => setBig(false)}
            aria-label="Close full screen code"
            className="page-in fixed inset-0 z-50 flex flex-col items-center justify-center bg-char text-warm"
          >
            <span className="display text-[19vw] leading-none">{code}</span>
            <span className="mt-8 text-sm text-warm/60">Tap to close</span>
          </button>
        )}
        <p className="display text-[54px] leading-none whitespace-nowrap">{code}</p>
        <p className="mt-5 text-[17px] leading-relaxed">
          This is your code. Show it to the photographer before you drive, and
          keep it: it&apos;s the only way to find your photos.
        </p>
        <div className="mt-8 grid gap-3">
          <button className="btn" onClick={() => (setBig(true), track("code_full_screen", { code }))}>
            Full screen for the windscreen
          </button>
          <Link href={`/photographer?code=${code}`} className="btn-outline">
            Take the photos myself
          </Link>
          <Link href={`/c/${code}`} className="btn-outline">
            See my photos
          </Link>
        </div>
      </div>
    );

  return (
    <div>
      <h1 className="display text-[34px] leading-none">Get a code</h1>
      <label htmlFor="plate" className="mt-8 block text-[15px] text-stone">
        Your number plate
      </label>
      <input
        id="plate"
        className="field mt-2"
        placeholder="DUBAI A 12345"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        value={plate}
        onChange={(e) => setPlate(e.target.value)}
      />
      <p className="mt-2 px-1 text-sm leading-snug text-stone">
        Used only to recognise your car in the photos. It is deleted after 3
        days.
      </p>
      <label className="mt-6 flex cursor-pointer items-start gap-4">
        <input
          type="checkbox"
          className="mt-0.5 size-6 shrink-0 accent-[#262320]"
          checked={removeOthers}
          onChange={(e) => (setRemoveOthers(e.target.checked), track("consent_changed", { box: "remove other cars", checked: e.target.checked }))}
        />
        <span className="text-[16px] leading-snug">
          Remove other cars from my photos
          <span className="mt-1 block text-sm text-stone">
            Untick this if you want your friends&apos; cars in the shot.
          </span>
        </span>
      </label>
      <label className="panel mt-6 flex cursor-pointer items-start gap-4">
        <input
          type="checkbox"
          className="mt-0.5 size-6 shrink-0 accent-[#262320]"
          checked={agree}
          onChange={(e) => (setAgree(e.target.checked), track("consent_changed", { box: "photo consent", checked: e.target.checked }))}
        />
        <span className="text-[16px] leading-snug">
          I agree to be photographed, for myself and everyone in my car. Photos
          are found only with my code.{" "}
          <Link href="/privacy" className="link text-stone">
            Privacy
          </Link>
        </span>
      </label>
      {error && <p className="mt-4 text-[15px] text-alert">{error}</p>}
      <button
        className="btn mt-6"
        disabled={!agree || !/[0-9]/.test(plate) || busy}
        onClick={getCode}
      >
        {busy ? "Creating your code" : "Get my code"}
      </button>
    </div>
  );
}

export default function GatedGetCode() {
  return (
    <BetaGate role="driver">
      <GetCode />
    </BetaGate>
  );
}
