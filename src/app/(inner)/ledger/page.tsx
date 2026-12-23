"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PID_RE } from "@/lib/codes";
import { Page, Row, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";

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
  const t = useT();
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

  if (pid === null) return <Page title="Earnings" tabs="photographer">{null}</Page>;
  if (!pid)
    return (
      <Page title="Earnings" tabs="photographer">
        <p className="ios-intro t-body mt-2 px-1">Enter your photographer code first.</p>
        <Link href="/photographer" className="ios-btn mt-6">
          {t("Go to photographer")}
        </Link>
      </Page>
    );

  return (
    <Page title="Earnings" tabs="photographer">
      <p className="ios-intro t-sub mt-1 px-1 text-stone">
        Photographer code <span className="mono-code text-char">{pid}</span>
      </p>
      {l && (
        <>
          <Section footer={`These are demo figures. You keep ${Math.round(l.share * 100)}% of AED ${l.priceAED} for every photo sold.`}>
            <div className="ios-row block py-4">
              <p className="t-foot text-stone">Earned</p>
              <p className="t-large mt-0.5">AED {l.earnedAED}</p>
            </div>
            <Row label="Uploaded" detail={l.photosUploaded} />
            <Row label="Sold" detail={l.photosSold} />
            <Row label="Sell rate" detail={`${l.photosUploaded ? Math.round((100 * l.photosSold) / l.photosUploaded) : 0}%`} />
          </Section>
          <Section header="Sales" footer={l.sales.length === 0 ? "You haven't sold a photo yet." : undefined}>
            {l.sales.length > 0 &&
              l.sales.map((s, i) => (
                <Row
                  key={i}
                  label={<span className="mono-code">{s.code}</span>}
                  sub={new Date(s.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                  detail={`+AED ${l.priceAED * l.share}`}
                />
              ))}
          </Section>
        </>
      )}
    </Page>
  );
}

export default function GatedLedger() {
  return (
    <BetaGate role="photographer">
      <Ledger />
    </BetaGate>
  );
}
