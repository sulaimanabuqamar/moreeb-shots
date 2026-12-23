"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useState } from "react";
import { track } from "@/lib/beta";
import { Page } from "@/components/ios";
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
      <Page title="Your photographer code" back>
        <p className="mono-code mt-3 text-[min(52px,13vw)] leading-none">{pid}</p>
        <p className="t-sub mt-3 text-stone">{t("Keep it. Your sales and earnings are tracked under this code.")}</p>
        <Link href="/photographer" className="ios-btn mt-8">
          {t("Start shooting")}
        </Link>
      </Page>
    );

  return (
    <Page title="Become a photographer" back>
      <p className="t-body mt-1 text-stone">{t("You shoot cars on the dune. Drivers buy their photos, and you keep 80% of every sale.")}</p>
      {error && <p className="t-foot mt-3 text-alert">{t(error)}</p>}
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
