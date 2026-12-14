"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useEffect, useState } from "react";
import { normalizeCode } from "@/lib/codes";
import { track } from "@/lib/beta";

type R = {
  code: string; colour: string; model: string; status: string; created_at: string; accepted_name: string | null;
  photos: number; done_at: string | null; processed: boolean;
};
const NO_ANSWER_MS = 5 * 60 * 1000;

// The driver's view of their photographer request, from the car. Updates by itself every few seconds.
function RequestStatus() {
  const [code, setCode] = useState("");
  const [r, setR] = useState<R | null | undefined>(undefined);
  const [now, setNow] = useState(() => Date.now());
  const [inGallery, setInGallery] = useState(false); // confirmed: photos in the gallery and none still being prepared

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

  // The request's "processed" flag only says a pass of the erase job finished after the last upload. Before saying
  // the photos are ready, check the gallery itself (a photo-store list, so only at this last step and every 15 s).
  const candidate = !!r && (r.processed || r.status === "done");
  useEffect(() => {
    if (!candidate || inGallery || !code) return;
    let stop = false;
    const check = async () => {
      try {
        const g = await fetch(`/api/gallery?code=${code}`, { cache: "no-store" }).then((x) => x.json());
        if (!stop && Array.isArray(g.photos) && g.photos.length > 0 && !g.waiting) setInGallery(true);
      } catch {}
    };
    check();
    const t = setInterval(check, 15000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [candidate, inGallery, code]);

  if (r === undefined) return <h1 className="display text-[34px] leading-none">Your photographer</h1>;
  if (!r)
    return (
      <div>
        <h1 className="display text-[34px] leading-none">Your photographer</h1>
        <p className="mt-5 text-[17px] leading-relaxed">
          There is no request for {code || "this code"}. Get a code first, then ask for a photographer.
        </p>
        <Link href="/driver/new" className="btn mt-8">
          Get a code
        </Link>
      </div>
    );

  const ready = inGallery;
  const steps: [string, boolean][] = [
    ["Waiting for a photographer", true],
    [r.accepted_name ? `${r.accepted_name} accepted` : "A photographer accepts", r.status !== "waiting"],
    ["Being photographed", ["shooting", "uploading", "done"].includes(r.status) || r.photos > 0],
    ["Photos uploading", r.status === "uploading" || r.status === "done" || r.photos > 0],
    ["Removing other cars", r.status === "done" || ready],
    ["Your photos are ready", ready],
  ];
  const current = steps.map(([, d]) => d).lastIndexOf(true);
  const waitedTooLong = r.status === "waiting" && now - new Date(r.created_at).getTime() > NO_ANSWER_MS;

  return (
    <div>
      <h1 className="display text-[34px] leading-none">Your photographer</h1>
      <p className="mt-3 text-[15px] text-stone">
        {r.colour} {r.model}, code <span className="wide font-bold text-char">{r.code}</span>
      </p>
      <ol className="mt-8 border-t border-line">
        {steps.map(([label, done], i) => (
          <li
            key={i}
            className={`flex items-center gap-4 border-b border-line py-4 text-[17px] ${i === current ? "font-bold" : done ? "" : "text-stone/60"}`}
          >
            <span
              className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${done ? "bg-char text-warm" : "border border-line"}`}
            >
              {done && i < current ? "✓" : i + 1}
            </span>
            <span>{label}</span>
          </li>
        ))}
      </ol>
      {waitedTooLong && (
        <p className="mt-5 text-[16px] leading-relaxed">
          No photographer has accepted yet. Your request stays open, and this page updates when one does. You can also
          drive to the booth at the foot of the dune and show your code.
        </p>
      )}
      {r.status === "accepted" && (
        <p className="mt-5 text-[16px] leading-relaxed">
          {r.accepted_name} will photograph your climb from the foot of the dune. Drive up when you are ready.
        </p>
      )}
      {r.status === "done" && !ready && (
        <p className="mt-5 text-[16px] leading-relaxed">
          {r.photos} {r.photos === 1 ? "photo is" : "photos are"} being prepared. This takes about 2 minutes, and this
          page updates by itself.
        </p>
      )}
      {ready ? (
        <Link href={`/c/${r.code}`} className="btn mt-8" onClick={() => track("request_open_photos", { code: r.code })}>
          See your photos
        </Link>
      ) : (
        <Link href={`/c/${r.code}`} className="btn-outline mt-8">
          See my photos
        </Link>
      )}
    </div>
  );
}

export default function GatedRequest() {
  return (
    <BetaGate role="driver">
      <RequestStatus />
    </BetaGate>
  );
}
