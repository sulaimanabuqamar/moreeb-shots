"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

// Printable sign for the photographer's spot: drivers scan it to opt in.
export default function QrSign() {
  const [src, setSrc] = useState("");
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = `${window.location.origin}/optin`;
    setUrl(u);
    QRCode.toDataURL(u, { width: 720, margin: 1, color: { dark: "#3b1d0c", light: "#ffffff" } }).then(setSrc);
  }, []);
  return (
    <div className="card space-y-4 text-center">
      <p className="text-xs font-bold tracking-[0.25em] text-dune-dark uppercase">Tal Moreeb · Liwa</p>
      <h1 className="text-3xl font-black text-dusk">Want photos of your climb?</h1>
      <p className="text-sm">Scan before you drive. Cars only, faces blurred, no plates stored.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="QR code to opt in" className="mx-auto w-full max-w-xs" />}
      <p className="text-lg font-bold" dir="rtl" lang="ar">
        امسح الرمز قبل الصعود
      </p>
      <p className="font-mono text-xs break-all text-ink/50">{url}</p>
      <button className="btn-light print:hidden" onClick={() => window.print()}>
        Print this sign
      </button>
    </div>
  );
}
