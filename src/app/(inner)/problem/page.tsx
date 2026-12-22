"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { screenName, sendFeedback } from "@/lib/beta";
import { Page, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";

export default function Problem() {
  const t = useT();
  const [text, setText] = useState("");
  const [from, setFrom] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const r = document.referrer ? new URL(document.referrer) : null;
      if (r && r.origin === window.location.origin) setFrom(screenName(r.pathname));
    } catch {}
  }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await sendFeedback("problem", { wentWrong: text, screen: from });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <Page title="Thanks, we got it" back>
        <p className="ios-intro t-body mt-2 px-1">{t("We'll look at what happened before the next test.")}</p>
        <Link href="/" className="ios-btn mt-6">
          {t("Back to the start")}
        </Link>
      </Page>
    );

  return (
    <Page title="Report a problem" back>
      <form onSubmit={send} data-beta-private>
        <Section
          header={<label htmlFor="problem">{t("What went wrong?")}</label>}
          footer="We also send the last few things you tapped, so we can see where it happened. Please don't write your plate here."
        >
          <textarea id="problem" className="ios-textarea min-h-40" value={text} onChange={(e) => setText(e.target.value)} />
        </Section>
        {error && <p className="t-foot mt-3 px-4 text-alert">{t(error)}</p>}
        <button className="ios-btn mt-8" disabled={busy || !text.trim()}>
          {busy ? t("Sending") : t("Send")}
        </button>
      </form>
    </Page>
  );
}
