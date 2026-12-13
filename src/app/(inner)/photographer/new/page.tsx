"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useState } from "react";
import { track } from "@/lib/beta";

function NewPhotographer() {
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
      <div>
        <p className="text-[15px] text-stone">Your photographer code</p>
        <p className="display mt-2 text-[56px] leading-none">{pid}</p>
        <p className="mt-5 text-[17px] leading-relaxed">
          Keep it. Your sales and earnings are tracked under this code.
        </p>
        <Link href="/photographer" className="btn mt-8">
          Start shooting
        </Link>
      </div>
    );

  return (
    <div>
      <h1 className="display text-[34px] leading-none">Become a photographer</h1>
      <p className="mt-5 text-[17px] leading-relaxed">
        You shoot cars on the dune. Drivers buy their photos, and you keep 80% of every sale.
      </p>
      {error && <p className="mt-4 text-[15px] text-alert">{error}</p>}
      <button className="btn mt-8" disabled={busy} onClick={create}>
        {busy ? "Creating your code" : "Get a photographer code"}
      </button>
    </div>
  );
}

export default function GatedNewPhotographer() {
  return (
    <BetaGate role="photographer">
      <NewPhotographer />
    </BetaGate>
  );
}
