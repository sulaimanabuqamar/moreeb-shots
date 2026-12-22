"use client";
// Share a bought photo as a link. "Hide my plate" (on by default) blurs the driver's number plate in the shared copy only.
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";
import { shareLink } from "@/lib/shareLink";

export default function ShareSheet({ code, id, onClose }: { code: string; id: string; onClose: () => void }) {
  const [found, setFound] = useState<boolean | null>(null);
  const [hide, setHide] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch(`/api/share?code=${code}&id=${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setFound(!!j.plateFound))
      .catch(() => setFound(false));
  }, [code, id]);

  async function go() {
    setBusy(true);
    setMsg("");
    try {
      const m = await shareLink(code, id, !!found && hide);
      if (m) setMsg(m);
      else onClose();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-char/45" onClick={busy ? undefined : onClose}>
      <div
        className="sheet-in w-full max-w-md rounded-t-3xl bg-warm px-6 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="display text-[26px] leading-tight">Share this photo</h2>
        <p className="mt-3 text-[16px] leading-relaxed">The link shows the photo and a button to book a climb. It never shows your name or code.</p>
        {found === null && <p className="mt-5 text-[15px] text-stone">Looking for your number plate…</p>}
        {found === true && (
          <div className="mt-5 flex items-center justify-between gap-4 border-y border-line py-4">
            <div>
              <p className="text-[17px] font-semibold">Hide my plate</p>
              <p className="text-[15px] text-stone">
                {hide ? "Your plate is blurred in the shared copy. Your own download stays sharp." : "The shared copy shows your plate."}
              </p>
            </div>
            <button
              role="switch"
              aria-checked={hide}
              aria-label="Hide my plate"
              onClick={() => (setHide(!hide), track("tap", { label: `Hide my plate: ${!hide ? "on" : "off"}`, el: "switch" }))}
              className={`relative h-9 w-16 shrink-0 rounded-full transition-colors duration-150 ${hide ? "bg-char" : "bg-line"}`}
            >
              <span className={`absolute top-1 size-7 rounded-full bg-white transition-[left] duration-150 ${hide ? "left-8" : "left-1"}`} />
            </button>
          </div>
        )}
        {found === false && (
          <p className="mt-5 border-y border-line py-4 text-[16px] leading-relaxed">
            We couldn&apos;t find a number plate in this photo, so nothing is blurred. The shared copy is the photo as you bought it.
          </p>
        )}
        <button className="btn mt-6" disabled={busy || found === null} onClick={go}>
          {busy ? "Making the link…" : "Share link"}
        </button>
        {msg && <p className="mt-3 text-center text-[15px] text-stone">{msg}</p>}
        <button className="btn-outline mt-3" disabled={busy} onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
