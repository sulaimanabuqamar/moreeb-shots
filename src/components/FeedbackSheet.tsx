"use client";
import { useEffect, useState } from "react";
import { sendFeedback, track } from "@/lib/beta";
import { WHO } from "@/lib/who";
import { Section, Segmented, Sheet } from "@/components/ios";
import { useT } from "@/lib/i18n";

// Asked once per person: a driver after buying or downloading, a photographer after an upload has finished.
// Never as a page opens, and never over a photo that hasn't been seen yet.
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

  // Counts as asked once it is really on the screen.
  useEffect(() => {
    try {
      localStorage.setItem("ms_fb", new Date().toISOString());
    } catch {}
  }, []);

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

const ASKED = ["ms_fb", "ms_fb_driver", "ms_fb_photographer"]; // the last two: asked before 23 December, one for each side

/** Each person is asked once in total, whichever side they use first. */
export function canAsk() {
  try {
    return !ASKED.some((k) => localStorage.getItem(k));
  } catch {
    return false;
  }
}
