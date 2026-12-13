"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PID_RE } from "@/lib/codes";

type L = {
  pid: string;
  photosUploaded: number;
  photosSold: number;
  earnedAED: number;
  priceAED: number;
  share: number;
  sales: { at: string; code: string }[];
};

function Ledger() {
  const [pid, setPid] = useState<string | null>(null);
  const [l, setL] = useState<L | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("pid");
    let p = q && PID_RE.test(q) ? q : null;
    try {
      p = p || localStorage.getItem("ms_pid");
    } catch {}
    setPid(p || "");
  }, []);

  useEffect(() => {
    if (!pid) return;
    const go = () => fetch(`/api/ledger?pid=${pid}`, { cache: "no-store" }).then((r) => r.json()).then(setL);
    go();
    const t = setInterval(go, 15000);
    return () => clearInterval(t);
  }, [pid]);

  if (pid === null) return null;
  if (!pid)
    return (
      <div>
        <h1 className="display text-[34px] leading-none">My earnings</h1>
        <p className="mt-5 text-[17px]">Enter your photographer code first.</p>
        <Link href="/photographer" className="btn mt-8">
          Go to photographer
        </Link>
      </div>
    );

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h1 className="display text-[34px] leading-none">My earnings</h1>
        <span className="wide text-sm font-bold">{pid}</span>
      </div>
      {!l ? null : (
        <>
          <p className="display mt-8 text-[56px] leading-none">AED {l.earnedAED}</p>
          <p className="mt-3 text-[15px] text-stone">
            These are demo figures. You keep {Math.round(l.share * 100)}% of AED {l.priceAED} for every photo sold.
          </p>
          <dl className="mt-8 grid grid-cols-3 border-y border-line py-5 text-center">
            <Stat n={l.photosUploaded} label="Uploaded" />
            <Stat n={l.photosSold} label="Sold" />
            <Stat
              n={`${l.photosUploaded ? Math.round((100 * l.photosSold) / l.photosUploaded) : 0}%`}
              label="Sell rate"
            />
          </dl>
          <h2 className="mt-10 text-[19px] font-bold">Sales</h2>
          {l.sales.length === 0 ? (
            <p className="mt-2 text-[16px] text-stone">You haven&apos;t sold a photo yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {l.sales.map((s, i) => (
                <li key={i} className="flex justify-between py-3 text-[16px]">
                  <span className="wide font-bold">{s.code}</span>
                  <span className="text-stone">
                    {new Date(s.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                  <span>+AED {l.priceAED * l.share}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/photographer" className="btn-outline mt-10">
            Back to shooting
          </Link>
        </>
      )}
    </div>
  );
}

function Stat({ n, label }: { n: number | string; label: string }) {
  return (
    <div>
      <dd className="display text-[28px] leading-none">{n}</dd>
      <dt className="mt-1.5 text-sm text-stone">{label}</dt>
    </div>
  );
}

export default function GatedLedger() {
  return (
    <BetaGate role="photographer">
      <Ledger />
    </BetaGate>
  );
}
