"use client";
import { useState } from "react";
import { sendFeedback, track } from "@/lib/beta";
import { WHO } from "@/lib/who";
import { Section, Segmented, Sheet } from "@/components/ios";
import { useT } from "@/lib/i18n";

// Asked once: a driver after their photos first show, a photographer after their first upload.
export default function FeedbackSheet({ onClose, title }: { onClose: () => void; title: string }) {
  const t = useT();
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

  const skip = () => {
    track("feedback_skipped");
    onClose();
  };

  return (
    <Sheet title={sent ? "" : title} onClose={sent ? undefined : skip} closeLabel="Not now" privateData>
      {sent ? (
        <p className="t-large py-12 text-center">{t("Thank you")}</p>
      ) : (
        <>
          <Section header="Who are you?">
            <div className="grid gap-2.5 pt-1">
              {WHO.map((w) => (
                <button key={w} type="button" className="ios-choice" aria-pressed={who === w} onClick={() => (setWho(w), track("tap", { label: `Who: ${w}`, el: "button" }))}>
                  {t(w)}
                </button>
              ))}
            </div>
          </Section>
          <Section header="Are you from Al Dhafra?">
            <div className="pt-1">
              <Segmented
                label="Are you from Al Dhafra?"
                options={[[true, "Yes"], [false, "No"]]}
                value={fromDhafra}
                onChange={(v) => (setFromDhafra(v), track("tap", { label: `From Al Dhafra: ${v ? "Yes" : "No"}`, el: "button" }))}
              />
            </div>
          </Section>
          <Section header="How was it, from 1 to 5?">
            <div className="pt-1">
              <div className="ios-seg" role="group" aria-label={t("Rating")}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" className="ios-choice" aria-label={t("Rating {n}", { n })} aria-pressed={rating === n} onClick={() => (setRating(n), track("tap", { label: `Rating ${n}`, el: "button" }))}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </Section>
          <Section header="Would you come back to Tal Moreeb outside the festival to get photos like this?">
            <div className="pt-1">
              <Segmented
                label="Would you come back"
                options={[["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]]}
                value={comeBack}
                onChange={(v) => (setComeBack(v as "yes" | "maybe" | "no"), track("tap", { label: `Come back: ${v}`, el: "button" }))}
              />
            </div>
          </Section>
          <Section header={<label htmlFor="fb-wrong">{t("What went wrong?")}</label>}>
            <textarea id="fb-wrong" className="ios-textarea" placeholder={t("Optional")} value={wentWrong} onChange={(e) => setWentWrong(e.target.value)} />
          </Section>
          <Section header={<label htmlFor="fb-add">{t("What would you add?")}</label>}>
            <textarea id="fb-add" className="ios-textarea" placeholder={t("Optional")} value={wouldAdd} onChange={(e) => setWouldAdd(e.target.value)} />
          </Section>
          {error && <p className="t-foot mt-3 text-alert">{error}</p>}
          <button className="ios-btn mt-8" disabled={busy || (!who && fromDhafra === null && !rating && !comeBack && !wentWrong.trim() && !wouldAdd.trim())} onClick={send}>
            {busy ? t("Sending") : t("Send")}
          </button>
        </>
      )}
    </Sheet>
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
