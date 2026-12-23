"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useEffect, useState } from "react";
import { normalizeCode } from "@/lib/codes";
import { track } from "@/lib/beta";
import { Page, Row, Section } from "@/components/ios";
import { heldNote, readyTitle } from "@/lib/readiness";
import { useT } from "@/lib/i18n";

type R = {
  code: string; colour: string; model: string; status: string; created_at: string; accepted_name: string | null;
  photos: number; done_at: string | null; processed: boolean;
};
const NO_ANSWER_MS = 5 * 60 * 1000;

// The driver's view of their photographer request, from the car. Updates by itself every few seconds.
function RequestStatus() {
  const t = useT();
  const [code, setCode] = useState("");
  const [r, setR] = useState<R | null | undefined>(undefined);
  const [now, setNow] = useState(() => Date.now());
  // Once the job has finished: how many photos are shown and how many were held back (car not found).
  const [counts, setCounts] = useState<{ ready: number; held: number } | null>(null);

  useEffect(() => {
    const c = normalizeCode(new URLSearchParams(window.location.search).get("code") || "");
    setCode(c);
    if (!c) return setR(null);
    let stop = false;
    let last = "";
    const load = async () => {
      try {
        const j = await fetch(`/api/request?code=${c}`, { cache: "no-store" }).then((x) => x.json());
        if (stop) return;
        setR(j.request ?? null);
        const s = j.request ? `${j.request.status}${j.request.processed ? "+ready" : ""}` : "none";
        if (s !== last) (last = s), track("request_seen", { code: c, step: s });
      } catch {}
    };
    load();
    const t = setInterval(load, 4000);
    const n = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stop = true;
      clearInterval(t);
      clearInterval(n);
    };
  }, []);

  const processed = !!r?.processed;
  const uploaded = r?.photos ?? 0;
  useEffect(() => {
    if (!processed || !code) return;
    let stop = false;
    fetch(`/api/gallery?code=${code}`, { cache: "no-store" })
      .then((x) => x.json())
      .then((g) => !stop && setCounts({ ready: g.photos?.length ?? 0, held: g.held ?? 0 }))
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [processed, uploaded, code]);

  if (r === undefined) return <Page title="Your photographer" back tabs="driver">{null}</Page>;
  if (!r)
    return (
      <Page title="Your photographer" back tabs="driver">
        <p className="ios-intro t-body mt-2 px-1">{t("There is no request for {code}. Get a code first, then ask for a photographer.", { code: code || t("this code") })}</p>
        <Link href="/driver/new" className="ios-btn mt-6">
          {t("Get a code")}
        </Link>
      </Page>
    );

  // Ready only once the counts are in, so the page never says "ready" about photos the driver can't see.
  const ready = r.processed && !!counts && counts.ready > 0;
  const noneFound = r.processed && !!counts && counts.ready === 0 && counts.held > 0;
  const steps: [string, boolean][] = [
    ["Waiting for a photographer", true],
    [r.accepted_name ? `${r.accepted_name} accepted` : "A photographer accepts", r.status !== "waiting"],
    ["Being photographed", ["shooting", "uploading", "done"].includes(r.status) || r.photos > 0],
    ["Photos uploading", r.status === "uploading" || r.status === "done" || r.photos > 0],
    ["Removing other cars", r.status === "done" || r.processed],
    [counts && r.processed ? readyTitle(counts.ready, counts.held) : "Your photos are ready", ready || noneFound],
  ];
  const current = steps.map(([, d]) => d).lastIndexOf(true);
  const waitedTooLong = r.status === "waiting" && now - new Date(r.created_at).getTime() > NO_ANSWER_MS;

  const note = waitedTooLong
    ? "No photographer has accepted yet. Your request stays open, and this page updates when one does. You can also drive to the booth at the foot of the dune and show your code."
    : r.status === "accepted"
      ? `${r.accepted_name} will photograph your climb from the foot of the dune. Drive up when you are ready.`
      : r.processed && counts && counts.held > 0
        ? heldNote(counts.ready, counts.held)
        : r.status === "done" && !r.processed
          ? `${r.photos} ${r.photos === 1 ? "photo is" : "photos are"} being prepared. This usually takes under a minute, and this page updates by itself.`
          : "This page updates by itself.";

  return (
    <Page title="Your photographer" back tabs="driver">
      <p className="ios-intro t-sub mt-1 px-1 text-stone">
        {r.colour} {r.model}, {t("code")} <span className="mono-code text-char">{r.code}</span>
      </p>
      <Section footer={t(note)}>
        {steps.map(([label, done], i) => (
          <Row
            key={i}
            icon={
              <span
                className={`flex size-6 items-center justify-center rounded-full text-[13px] font-semibold ${
                  done ? "bg-tint text-[var(--ms-on-tint)]" : "border border-[var(--ms-label3)] text-stone"
                }`}
                aria-hidden="true"
              >
                {done && i < current ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
            }
            label={<span className={i === current ? "font-semibold" : done ? "" : "text-stone"}>{t(label)}</span>}
          />
        ))}
      </Section>
      {ready ? (
        <Link href={`/c/${r.code}`} className="ios-btn mt-8" onClick={() => track("request_open_photos", { code: r.code })}>
          {t("See your photos")}
        </Link>
      ) : (
        <Section>
          <Row label="See my photos" href={`/c/${r.code}`} />
        </Section>
      )}
    </Page>
  );
}

export default function GatedRequest() {
  return (
    <BetaGate role="driver">
      <RequestStatus />
    </BetaGate>
  );
}
