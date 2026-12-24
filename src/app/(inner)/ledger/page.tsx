"use client";
import BetaGate from "@/components/BetaGate";
import { useEffect, useState } from "react";
import { Page, Row, Section } from "@/components/ios";
import { call } from "@/lib/api";
import { dayLabel, dubaiToday } from "@/lib/days";
import { useT } from "@/lib/i18n";
import { photographerId } from "@/lib/phone";
import { spotOf } from "@/lib/spots";
import { and } from "@/lib/when";

type L = { photosUploaded: number; photosSold: number; earnedAED: number; priceAED: number; share: number; sales: { at: string; car: string; spot: string }[] };

// What a photographer has earned, sale by sale: the car, the place and the time.
function Earnings() {
  const t = useT();
  const [l, setL] = useState<L | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let here = true;
    const load = async () => {
      const pid = await photographerId();
      const r = await call<L>(`/api/ledger?pid=${pid}`);
      if (!here) return;
      if (r.sales) setL(r as L);
      setError(r.ok ? "" : pid ? r.error! : "No connection. Please try again.");
    };
    load();
    const id = setInterval(load, 15000);
    return () => {
      here = false;
      clearInterval(id);
    };
  }, []);

  const when = (at: string) => `${t(dayLabel(dubaiToday(Date.parse(at)), false))} ${new Date(at).toLocaleTimeString("en-GB", { timeStyle: "short", timeZone: "Asia/Dubai" })}`;
  return (
    <Page title="Earnings" tabs="photographer">
      {!l && error && <p className="t-body mt-2 text-alert">{t(error)}</p>}
      {l && (
        <>
          <p className="mono-code mt-3 text-[clamp(44px,14.6vw,58px)] leading-[1.12]">{t(`AED ${l.earnedAED}`)}</p>
          <p className="t-sub text-stone">{t("Earned")}</p>
          <Section footer={`These are demo figures. You keep ${Math.round(l.share * 100)}% of AED ${l.priceAED} for every photo sold.`}>
            <Row label="Uploaded" detail={l.photosUploaded} />
            <Row label="Sold" detail={l.photosSold} />
            <Row label="Sell rate" detail={`${l.photosUploaded ? Math.round((100 * l.photosSold) / l.photosUploaded) : 0}%`} />
          </Section>
          <Section prominent header="Sales" footer={l.sales.length === 0 ? "You haven't sold a photo yet." : undefined}>
            {l.sales.map((s, i) => (
              <Row key={i} label={<span className="font-bold">{s.car || t("A car")}</span>} sub={and(t, t(spotOf(s.spot).name), when(s.at))} detail={`AED ${l.priceAED * l.share}`} />
            ))}
          </Section>
        </>
      )}
    </Page>
  );
}

export default function GatedEarnings() {
  return (
    <BetaGate role="photographer">
      <Earnings />
    </BetaGate>
  );
}
