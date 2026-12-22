"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useState } from "react";
import { track } from "@/lib/beta";
import { Page, Row, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";

function NewPhotographer() {
  const t = useT();
  const [pid, setPid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/photographer/new", { method: "POST" });
      const j = await r.json();
      if (!r.ok || !j.pid) throw new Error(j.error || "Could not create a code. Please try again.");
      try {
        localStorage.setItem("ms_pid", j.pid);
      } catch {}
      track("photographer_created", { pid: j.pid });
      setPid(j.pid);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (pid)
    return (
      <Page title="Your code" back>
        <div className="ios-group mt-2 px-4 py-5 text-center">
          <p className="t-foot text-stone">Your photographer code</p>
          <p className="mono-code mt-2 text-[48px] leading-none font-bold">{pid}</p>
          <p className="t-sub mt-3 text-stone">Keep it. Your sales and earnings are tracked under this code.</p>
        </div>
        <Link href="/photographer" className="ios-btn mt-8">
          {t("Start shooting")}
        </Link>
      </Page>
    );

  return (
    <Page title="Become a photographer" back>
      <Section footer="Drivers buy their photos, and you keep 80% of every sale.">
        <Row label="You shoot cars on the dune." />
      </Section>
      {error && <p className="t-foot mt-3 px-4 text-alert">{error}</p>}
      <button className="ios-btn mt-8" disabled={busy} onClick={create}>
        {busy ? t("Creating your code") : t("Get a photographer code")}
      </button>
    </Page>
  );
}

export default function GatedNewPhotographer() {
  return (
    <BetaGate role="photographer">
      <NewPhotographer />
    </BetaGate>
  );
}
