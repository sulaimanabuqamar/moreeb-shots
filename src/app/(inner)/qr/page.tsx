"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

// Printable sign for the photographer's spot: drivers scan it to get a code.
// Always points at the public address, wherever the sign is printed from.
const SITE = "https://moreeb-shots.abuqamar.dev";
export default function QrSign() {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(`${SITE}/driver/new`, {
      width: 720,
      margin: 1,
      color: { dark: "#262320", light: "#ffffff" },
    }).then(setSrc);
  }, []);
  return (
    <div className="mx-auto min-h-svh max-w-md bg-cell px-6 pt-16 pb-10 text-center">
      <h1 className="t-large">Photos of your climb?</h1>
      <p className="mt-4 text-[17px]">Scan before you drive.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="QR code: get a code" className="mx-auto mt-8 w-full max-w-72" />}
      <p className="wide mt-3 text-[15px] font-bold">moreeb-shots.abuqamar.dev</p>
      <p className="mt-6 text-[19px] font-bold" dir="rtl" lang="ar">
        امسح الرمز قبل الصعود
      </p>
      <p className="mt-2 text-[15px] text-stone">Get a code before you drive. Your photos are found with it, and only with it.</p>
      <button className="ios-plain block mt-8 print:hidden" onClick={() => window.print()}>
        Print this sign
      </button>
    </div>
  );
}
