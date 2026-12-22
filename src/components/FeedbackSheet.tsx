"use client";
import { useState } from "react";
import { sendFeedback, track } from "@/lib/beta";
import { WHO } from "@/lib/who";

// Asked once: a driver after their photos first show, a photographer after their first upload.
export default function FeedbackSheet({ onClose, title }: { onClose: () => void; title: string }) {
  const [who, setWho] = useState<string | null>(null);
  const [fromDhafra, setFromDhafra] = useState<boolean | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [comeBack, setComeBack] = useState<"yes" | "maybe" | "no" | null>(null);
  const [wentWrong, setWentWrong] = useState("");
  const [wouldAdd, setWouldAdd] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    setBusy(true);
    setError("");
    try {
      await sendFeedback("feedback", { who, fromDhafra, rating, comeBack, wentWrong, wouldAdd });
      setSent(true);
      setTimeout(onClose, 1400);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-char/45">
      <div className="sheet-in max-h-[92svh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-warm px-6 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))]" data-beta-private>
        {sent ? (
          <p className="display py-10 text-center text-[26px]">Thank you</p>
        ) : (
          <>
            <h2 className="display text-[26px] leading-tight">{title}</h2>
            <p className="mt-4 text-[15px] text-stone">Who are you?</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {WHO.map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={who === w}
                  onClick={() => (setWho(w), track("tap", { label: `Who: ${w}`, el: "button" }))}
                  className={`min-h-12 rounded-2xl border px-3 py-2 text-left text-[15px] font-semibold ${who === w ? "border-char bg-char text-warm" : "border-char/15"}`}
                >
                  {w}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[15px] text-stone">Are you from Al Dhafra?</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {([true, false] as const).map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  aria-pressed={fromDhafra === v}
                  onClick={() => (setFromDhafra(v), track("tap", { label: `From Al Dhafra: ${v ? "Yes" : "No"}`, el: "button" }))}
                  className={`min-h-12 rounded-2xl border px-3 py-2 text-center text-[15px] font-semibold ${fromDhafra === v ? "border-char bg-char text-warm" : "border-char/15"}`}
                >
                  {v ? "Yes" : "No"}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[15px] text-stone">How was it, from 1 to 5?</p>
            <div className="mt-2 grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`Rating ${n}`}
                  onClick={() => {
                    setRating(n);
                    track("tap", { label: `Rating ${n}`, el: "button" });
                  }}
                  className={`h-14 rounded-2xl border text-[19px] font-bold ${rating === n ? "border-char bg-char text-warm" : "border-char/15"}`}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[15px] text-stone">Would you come back to Tal Moreeb outside the festival to get photos like this?</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(["yes", "maybe", "no"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={comeBack === v}
                  onClick={() => (setComeBack(v), track("tap", { label: `Come back: ${v}`, el: "button" }))}
                  className={`min-h-12 rounded-2xl border px-3 py-2 text-center text-[15px] font-semibold ${comeBack === v ? "border-char bg-char text-warm" : "border-char/15"}`}
                >
                  {v === "yes" ? "Yes" : v === "maybe" ? "Maybe" : "No"}
                </button>
              ))}
            </div>
            <label htmlFor="fb-wrong" className="mt-5 block text-[15px] text-stone">
              What went wrong?
            </label>
            <textarea id="fb-wrong" className="textarea mt-2" value={wentWrong} onChange={(e) => setWentWrong(e.target.value)} />
            <label htmlFor="fb-add" className="mt-4 block text-[15px] text-stone">
              What would you add?
            </label>
            <textarea id="fb-add" className="textarea mt-2" value={wouldAdd} onChange={(e) => setWouldAdd(e.target.value)} />
            {error && <p className="mt-3 text-[15px] text-alert">{error}</p>}
            <div className="mt-6 grid gap-3">
              <button className="btn" disabled={busy || (!who && fromDhafra === null && !rating && !comeBack && !wentWrong.trim() && !wouldAdd.trim())} onClick={send}>
                {busy ? "Sending" : "Send"}
              </button>
              <button
                className="btn-outline"
                onClick={() => {
                  track("feedback_skipped");
                  onClose();
                }}
              >
                Not now
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** True the first time this phone should be asked (and remembers that it was). */
export function firstAsk(key: "driver" | "photographer") {
  try {
    if (localStorage.getItem(`ms_fb_${key}`)) return false;
    localStorage.setItem(`ms_fb_${key}`, new Date().toISOString());
    return true;
  } catch {
    return false;
  }
}
