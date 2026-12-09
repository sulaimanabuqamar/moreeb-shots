"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "ms_codes";

function rememberCode(code: string) {
  try {
    const list: string[] = JSON.parse(localStorage.getItem(KEY) || "[]");
    localStorage.setItem(KEY, JSON.stringify([code, ...list.filter((c) => c !== code)].slice(0, 5)));
  } catch {}
}

export default function OptIn() {
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [big, setBig] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (big) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [big]);

  async function getCode() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/optin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ consent: true }),
      });
      const j = await r.json();
      if (!r.ok || !j.code) throw new Error(j.error || "Something went wrong");
      rememberCode(j.code);
      setCode(j.code);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (code) {
    return (
      <div className="space-y-5">
        {big && (
          <button
            onClick={() => setBig(false)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black text-white"
          >
            <span className="font-mono text-[22vw] leading-none font-black tracking-tight">{code}</span>
            <span className="mt-6 text-sm opacity-60">Tap to close</span>
          </button>
        )}
        <div className="card text-center">
          <p className="text-sm font-semibold text-ink/60">Your claim code</p>
          <p className="my-3 font-mono text-6xl font-black tracking-tight text-dusk">{code}</p>
          <p className="text-sm text-ink/70" dir="rtl" lang="ar">
            رمز الاستلام الخاص بك
          </p>
        </div>
        <button className="btn" onClick={() => setBig(true)}>
          Show it big (for the windscreen)
        </button>
        <div className="card space-y-2 text-sm">
          <p>
            <b>Hold this up</b> or put your phone on the dashboard so the photographer can read the code
            before they shoot.
          </p>
          <p>
            <b>Keep this code.</b> It is the only way to find your photos. We don&apos;t know your name or
            plate, so we can&apos;t look them up any other way.
          </p>
          <button
            className="btn-light mt-2"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code);
                setCopied(true);
              } catch {}
            }}
          >
            {copied ? "Copied" : "Copy code"}
          </button>
        </div>
        <Link href={`/c/${code}`} className="btn-light">
          Later: see my photos
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-black text-dusk">Photos of your climb?</h1>
      <p className="text-sm text-ink/70">
        A local photographer can shoot your car on the dune. Read this first. It takes 20 seconds.
      </p>
      <section className="card space-y-3 text-sm leading-relaxed">
        <h2 className="text-base font-bold">Before anyone photographs your car</h2>
        <ul className="space-y-2">
          <li>📷 <b>Cars only.</b> Any face in a photo is blurred automatically.</li>
          <li>🚫 <b>We never record your number plate</b> and never search by it.</li>
          <li>🙈 <b>No name, phone or email.</b> We keep only your code and the time you agreed.</li>
          <li>🔑 <b>Only your code finds your photos.</b> Nobody else can browse them.</li>
          <li>🗑️ <b>Photos you don&apos;t buy are deleted after 24 hours.</b></li>
          <li>🧪 <b>Student demo:</b> payments are simulated. No real money.</li>
        </ul>
        <p className="border-t border-dusk/10 pt-3 text-right text-[13px] text-ink/70" dir="rtl" lang="ar">
          نصوّر السيارات فقط، ونخفي الوجوه تلقائياً، ولا نحفظ لوحة السيارة ولا اسمك. الصور التي لا
          تشتريها تُحذف بعد ٢٤ ساعة.
        </p>
      </section>
      <label className="card flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1 size-5 accent-[#3b1d0c]"
          checked={agree}
          onChange={(e) => setAgree(e.target.checked)}
        />
        <span>
          I agree to photos of my car being taken and kept as described above. I am the driver.
        </span>
      </label>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button className="btn" disabled={!agree || busy} onClick={getCode}>
        {busy ? "Creating your code…" : "Get my claim code"}
      </button>
      <p className="text-center text-xs text-ink/50">
        Changed your mind? Just don&apos;t show a code. No code, no photos.
      </p>
    </div>
  );
}
