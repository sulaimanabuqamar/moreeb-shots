"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { screenName, sendFeedback } from "@/lib/beta";

export default function Problem() {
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
      <div>
        <h1 className="display text-[34px] leading-none">Thanks, we got it</h1>
        <p className="mt-5 text-[17px] leading-relaxed">We&apos;ll look at what happened before the next test.</p>
        <Link href="/" className="btn mt-8">
          Back to the start
        </Link>
      </div>
    );

  return (
    <form onSubmit={send} data-beta-private>
      <h1 className="display text-[34px] leading-none">Report a problem</h1>
      <label htmlFor="problem" className="mt-8 block text-[15px] text-stone">
        What went wrong?
      </label>
      <textarea id="problem" className="textarea mt-2 min-h-40" value={text} onChange={(e) => setText(e.target.value)} />
      <p className="mt-2 px-1 text-sm leading-snug text-stone">
        We also send the last few things you tapped, so we can see where it happened. Please don&apos;t write your plate here.
      </p>
      {error && <p className="mt-4 text-[15px] text-alert">{error}</p>}
      <button className="btn mt-6" disabled={busy || !text.trim()}>
        {busy ? "Sending" : "Send"}
      </button>
    </form>
  );
}
