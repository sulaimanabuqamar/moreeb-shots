"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PID_RE } from "@/lib/codes";

type L = {
  pid: string;
  photosUploaded: number;
  photosSold: number;
  grossAED: number;
  earnedAED: number;
  priceAED: number;
  share: number;
  sales: { at: string; code: string }[];
};

export default function Ledger() {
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
      <div className="space-y-4">
        <h1 className="text-3xl font-black text-dusk">Photographer ledger</h1>
        <p className="text-sm text-ink/70">Open the Shoot page on your phone first to get your photographer ID.</p>
        <Link href="/shoot" className="btn">
          Go to Shoot
        </Link>
      </div>
    );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold text-ink/60">Photographer ledger</p>
        <h1 className="font-mono text-3xl font-black text-dusk">{pid}</h1>
        <p className="mt-1 text-xs text-ink/50">
          Anonymous ID on this phone. <span className="demo-tag">all figures are demo</span>
        </p>
      </div>
      {!l ? (
        <p className="text-sm text-ink/60">Loading…</p>
      ) : (
        <>
          <div className="rounded-3xl bg-dusk p-6 text-white">
            <p className="text-sm opacity-80">You earned (demo)</p>
            <p className="text-5xl font-black">AED {l.earnedAED}</p>
            <p className="mt-2 text-xs opacity-70">
              {Math.round(l.share * 100)}% of AED {l.priceAED} per photo sold · no real money
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <Stat n={l.photosUploaded} label="uploaded" />
            <Stat n={l.photosSold} label="sold" />
            <Stat n={`${l.photosUploaded ? Math.round((100 * l.photosSold) / l.photosUploaded) : 0}%`} label="sell rate" />
          </div>
          <div className="card text-sm">
            <p className="mb-2 font-bold">Sales</p>
            {l.sales.length === 0 ? (
              <p className="text-ink/60">No sales yet.</p>
            ) : (
              <ul className="divide-y divide-dusk/10">
                {l.sales.map((s, i) => (
                  <li key={i} className="flex justify-between py-2">
                    <span className="font-mono">{s.code}</span>
                    <span className="text-ink/60">
                      {new Date(s.at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
                    </span>
                    <span className="font-semibold">+AED {l.priceAED * l.share}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Link href="/shoot" className="btn-light">
            Back to Shoot
          </Link>
        </>
      )}
    </div>
  );
}

function Stat({ n, label }: { n: number | string; label: string }) {
  return (
    <div className="card p-3">
      <p className="text-2xl font-black text-dusk">{n}</p>
      <p className="text-xs text-ink/60">{label}</p>
    </div>
  );
}
