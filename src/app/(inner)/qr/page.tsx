"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { PRICE_AED } from "@/lib/codes";
import { tr, useT } from "@/lib/i18n";

// A printable sign: drivers scan it to book a photographer. Both languages are on it, whatever the phone's language.
// Always points at the public address, wherever the sign is printed from.
const SITE = "https://moreeb-shots.abuqamar.dev";
const Words = ({ lang }: { lang: "en" | "ar" }) => (
  <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
    <h1 className="t-large">{tr(lang, "Photos of your climb?")}</h1>
    <p className="mt-2 text-[19px] font-semibold">{tr(lang, "Scan to book a photographer.")}</p>
    <p className="mt-1 text-[15px] text-stone">{tr(lang, "Booking is free. You pay AED {price} for each photo you keep.", { price: PRICE_AED })}</p>
  </div>
);

export default function QrSign() {
  const t = useT();
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(`${SITE}/driver`, { width: 720, margin: 1, color: { dark: "#262320", light: "#ffffff" } }).then(setSrc);
  }, []);
  return (
    <div className="mx-auto min-h-svh max-w-md bg-cell px-6 pt-14 pb-10 text-center">
      <Words lang="en" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt={t("QR code: book a photographer")} className="mx-auto mt-7 w-full max-w-72" />}
      <p className="wide mt-3 mb-7 text-[15px] font-bold">moreeb-shots.abuqamar.dev</p>
      <Words lang="ar" />
      <button className="ios-plain block mt-8 print:hidden" onClick={() => window.print()}>
        {t("Print this sign")}
      </button>
    </div>
  );
}
