"use client";
import { useEffect, useState } from "react";

type S = Record<string, number | string | boolean>;

const ROWS: [string, string][] = [
  ["optIns", "Drivers opted in"],
  ["carsPhotographed", "Cars photographed"],
  ["claims", "Codes opened by visitors"],
  ["photosUploaded", "Photos uploaded (all time)"],
  ["photosLiveNow", "Photos stored right now"],
  ["photosSold", "Photos sold (demo)"],
  ["activePhotographers", "Photographers who uploaded"],
];

export default function Admin() {
  const [s, setS] = useState<S | null>(null);
  useEffect(() => {
    const go = () => fetch("/api/stats", { cache: "no-store" }).then((r) => r.json()).then(setS);
    go();
    const t = setInterval(go, 15000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black text-dusk">Stats</h1>
        <p className="text-xs text-ink/50">
          Aggregate counts only. Refreshes every 15 s. <span className="demo-tag">demo money</span>
        </p>
      </div>
      {!s ? (
        <p className="text-sm text-ink/60">Loading…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {ROWS.map(([k, label]) => (
              <div key={k} className="card p-4">
                <p className="text-3xl font-black text-dusk">{String(s[k] ?? 0)}</p>
                <p className="text-xs text-ink/60">{label}</p>
              </div>
            ))}
          </div>
          <div className="rounded-3xl bg-dusk p-5 text-white">
            <p className="text-sm opacity-80">Demo sales</p>
            <p className="text-3xl font-black">AED {String(s.grossAED)}</p>
            <p className="mt-1 text-sm">
              AED {String(s.toPhotographersAED)} to photographers · AED {String(s.platformAED)} platform
            </p>
            <p className="mt-2 text-xs opacity-60">Simulated payments. No real money.</p>
          </div>
          <div className="card text-sm">
            <p>
              Conversion: {Number(s.optIns) ? Math.round((100 * Number(s.claims)) / Number(s.optIns)) : 0}% of
              opted-in drivers came back with their code;{" "}
              {Number(s.photosUploaded) ? Math.round((100 * Number(s.photosSold)) / Number(s.photosUploaded)) : 0}% of
              photos were bought.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
