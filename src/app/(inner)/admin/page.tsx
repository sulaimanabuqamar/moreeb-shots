"use client";
import { useEffect, useState } from "react";

type S = Record<string, number | string | boolean>;

const ROWS: [string, string][] = [
  ["optIns", "Drivers who got a code"],
  ["carsPhotographed", "Cars photographed"],
  ["claims", "Codes opened by drivers"],
  ["photosUploaded", "Photos uploaded"],
  ["photosLiveNow", "Photos stored now"],
  ["photosSold", "Photos sold (demo)"],
  ["photographersRegistered", "Photographer codes"],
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

  const pct = (a: unknown, b: unknown) => (Number(b) ? `${Math.round((100 * Number(a)) / Number(b))}%` : "0%");

  return (
    <div>
      <h1 className="display text-[34px] leading-none">Stats</h1>
      <p className="mt-3 text-[15px] text-stone">Counts only. Updates every 15 seconds.</p>
      {s && (
        <>
          <dl className="mt-8 divide-y divide-line border-y border-line">
            {ROWS.map(([k, label]) => (
              <div key={k} className="flex items-baseline justify-between py-3.5">
                <dt className="text-[16px]">{label}</dt>
                <dd className="display text-[22px]">{String(s[k] ?? 0)}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mt-10 text-[19px] font-bold">Demo sales</h2>
          <p className="display mt-2 text-[40px] leading-none">AED {String(s.grossAED)}</p>
          <p className="mt-2 text-[16px] text-stone">
            AED {String(s.toPhotographersAED)} to photographers, AED {String(s.platformAED)} to the service. Simulated.
          </p>
          <p className="mt-8 text-[16px] leading-relaxed">
            {pct(s.claims, s.optIns)} of drivers came back with their code. {pct(s.photosSold, s.photosUploaded)} of
            photos were bought.
          </p>
        </>
      )}
    </div>
  );
}
