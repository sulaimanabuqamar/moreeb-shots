"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isInternal, track, uid } from "@/lib/beta";
import { normalizeCode } from "@/lib/codes";
import { requestLabel, type Gal, type Req } from "@/lib/requestLabel";
import { FieldRow, Fresh, Icons, Page, Row, Section, SelectRow } from "@/components/ios";
import { dubaiToday } from "@/lib/days";
import { DEFAULT_SPOT, SPOTS, isSpot } from "@/lib/spots";
import { useT } from "@/lib/i18n";

// The driver's code, at its own address (/driver/code?code=MS-XXXX), so Back always finds it. Tap it for the full screen.
function Code() {
  const t = useT();
  const router = useRouter();
  const [code, setCode] = useState<string | null>(null); // null = not read yet
  const [req, setReq] = useState<Req | null | undefined>(undefined); // undefined = still asking the server
  const [gal, setGal] = useState<Gal | null>(null);
  const [big, setBig] = useState(false);
  const [colour, setColour] = useState("");
  const [model, setModel] = useState("");
  const [spot, setSpot] = useState<string>(DEFAULT_SPOT);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let c = normalizeCode(new URLSearchParams(window.location.search).get("code") || "");
    try {
      if (!c) c = normalizeCode((JSON.parse(localStorage.getItem("ms_codes") || "[]") as string[])[0] || "");
    } catch {}
    setCode(c);
    if (!c) return;
    fetch(`/api/request?code=${c}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        setReq(j.request ?? null);
        if (j.request?.processed) fetch(`/api/gallery?code=${c}`, { cache: "no-store" }).then((r) => r.json()).then(setGal).catch(() => {});
      })
      .catch(() => setReq(null));
    // Booked for today? Then the photographer is asked for at that spot.
    fetch(`/api/book?uid=${uid()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        const b = (j.bookings ?? []).find((x: { climbOn: string; spot?: string }) => x.climbOn === dubaiToday());
        if (isSpot(b?.spot)) setSpot(b.spot);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    document.body.style.overflow = big ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [big]);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setAsking(true);
    setError("");
    try {
      const r = await fetch("/api/request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "create", code, colour, model, spot, uid: uid(), internal: isInternal() }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Couldn't send the request. Please try again.");
      track("request_created", { code, spot });
      router.push(`/driver/request?code=${code}`);
    } catch (err) {
      setError((err as Error).message);
      setAsking(false);
    }
  }

  if (code === null) return <Page title="Your code" back tabs="driver">{null}</Page>;
  if (!code)
    return (
      <Page title="Your code" back tabs="driver">
        <p className="ios-intro t-body mt-2">{t("You need a code before a photographer can take your photos.")}</p>
        <Link href="/driver/new" className="ios-btn mt-6">
          {t("Get a code")}
        </Link>
      </Page>
    );

  return (
    <Page title="Your code" back tabs="driver">
      {big && (
        <button onClick={() => setBig(false)} aria-label={t("Close full screen code")} className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg text-char">
          <span className="mono-code text-[15vw] leading-none whitespace-nowrap">{code}</span>
          <span className="t-foot mt-8 text-stone">{t("Tap to close")}</span>
        </button>
      )}
      <button type="button" className="mt-2 flex w-full items-center justify-between gap-2 py-2 text-start" aria-label={t("Show the code full screen")} onClick={() => (setBig(true), track("code_full_screen", { code }))}>
        <span className="mono-code text-[min(52px,13.1vw)] leading-none whitespace-nowrap" dir="ltr">{code}</span>
        <span className="shrink-0 text-[var(--ms-label3)]">{Icons.expand}</span>
      </button>
      <p className="t-sub mt-1 text-stone">{t("Keep it: it's how you find your photos.")}</p>

      {req && (
        <Section>
          <Row icon={Icons.car} label={requestLabel(req, gal)} sub={`${req.colour} ${req.model}`} href={`/driver/request?code=${code}`} />
        </Section>
      )}
      {req === null && (
        <form onSubmit={ask} className="mt-9">
          <h2 className="ios-section-header prominent">{t("Ask for a photographer")}</h2>
          <SelectRow label="Where" id="spot" options={SPOTS.map((s) => [s.id, s.name] as [string, string])} value={spot} onChange={setSpot} placeholder="Choose" />
          <div className="grid grid-cols-2 gap-4">
            <FieldRow label="Colour" id="colour" placeholder="White" autoComplete="off" value={colour} onChange={(e) => setColour(e.target.value)} />
            <FieldRow label="Model" id="model" placeholder="Land Cruiser" autoComplete="off" value={model} onChange={(e) => setModel(e.target.value)} />
          </div>
          {error && <p className="t-foot mt-3 text-alert">{t(error)}</p>}
          <div className="ios-cta mt-7">
            <button className="ios-btn" disabled={!colour.trim() || !model.trim() || asking}>
              {asking ? t("Sending your request") : t("Request a photographer")}
            </button>
          </div>
        </form>
      )}
    </Page>
  );
}

export default function GatedCode() {
  return (
    <BetaGate role="driver">
      <Fresh>
        <Code />
      </Fresh>
    </BetaGate>
  );
}
