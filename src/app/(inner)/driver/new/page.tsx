"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

function rememberCode(code: string) {
  try {
    const list: string[] = JSON.parse(localStorage.getItem("ms_codes") || "[]");
    localStorage.setItem("ms_codes", JSON.stringify([code, ...list.filter((c) => c !== code)].slice(0, 5)));
  } catch {}
}

export default function GetCode() {
  const [agree, setAgree] = useState(false);
  const [showFace, setShowFace] = useState(false);
  const [showPlate, setShowPlate] = useState(false);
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
        body: JSON.stringify({ consent: true, showFace, showPlate }),
      });
      const j = await r.json();
      if (!r.ok || !j.code) throw new Error(j.error || "Could not create a code. Try again.");
      rememberCode(j.code);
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
        <p className="text-[15px] text-stone">Your code</p>
        <p className="display mt-2 text-[64px] leading-none">{code}</p>
        <p className="mt-5 text-[17px] leading-relaxed">
          Show it to the photographer before you drive. Keep it: it&apos;s the only way to find your photos.
        </p>
        <div className="mt-8 grid gap-3">
          <button className="btn" onClick={() => setBig(true)}>
            Full screen for the windscreen
          </button>
          <Link href={`/c/${code}`} className="btn-quiet">
            See my photos later
          </Link>
        </div>
      </div>
    );

  return (
    <div>
      <h1 className="display text-[34px] leading-none">Get a code</h1>
      <label className="panel mt-8 flex cursor-pointer items-start gap-4">
        <input
          type="checkbox"
          className="mt-0.5 size-6 shrink-0 accent-[#262320]"
          checked={agree}
          onChange={(e) => setAgree(e.target.checked)}
        />
        <span className="text-[16px] leading-snug">
          I agree to be photographed. Faces and plates are blurred unless you choose to show yours.{" "}
          <Link href="/privacy" className="link text-stone">
            Privacy
          </Link>
        </span>
      </label>
      <fieldset className="mt-6">
        <legend className="text-[15px] text-stone">Optional. Leave these off to stay blurred.</legend>
        <div className="mt-3 grid gap-4 px-1">
          <label className="flex cursor-pointer items-start gap-4">
            <input
              type="checkbox"
              className="mt-0.5 size-6 shrink-0 accent-[#262320]"
              checked={showFace}
              onChange={(e) => setShowFace(e.target.checked)}
            />
            <span className="text-[16px] leading-snug">Show my face in my photos</span>
          </label>
          <label className="flex cursor-pointer items-start gap-4">
            <input
              type="checkbox"
              className="mt-0.5 size-6 shrink-0 accent-[#262320]"
              checked={showPlate}
              onChange={(e) => setShowPlate(e.target.checked)}
            />
            <span className="text-[16px] leading-snug">Show my number plate in my photos</span>
          </label>
        </div>
        <p className="mt-3 px-1 text-sm leading-snug text-stone">
          Only in the photos you buy, and only yours. Everyone else stays blurred.
        </p>
      </fieldset>
      {error && <p className="mt-4 text-[15px] text-alert">{error}</p>}
      <button className="btn mt-6" disabled={!agree || busy} onClick={getCode}>
        {busy ? "Creating your code" : "Get my code"}
      </button>
    </div>
  );
}
