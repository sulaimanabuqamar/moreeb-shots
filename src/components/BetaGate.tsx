"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isSignedUp, signUp, track, type Role } from "@/lib/beta";
import { FieldRow, Page, Tick } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { goBack } from "@/lib/nav";

// Before first use, drivers and photographers give a name and email (beta test). Shown in place of the screen.
export default function BetaGate({ role, children }: { role: Role; children: React.ReactNode }) {
  const [state, setState] = useState<"unknown" | "in" | "out">("unknown");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const t = useT();
  const router = useRouter();

  useEffect(() => {
    const ok = isSignedUp();
    setState(ok ? "in" : "out");
    if (!ok) track("signup_shown", { role });
  }, [role]);

  if (state === "in") return <>{children}</>;
  if (state === "unknown") return null;

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signUp(role, name, email);
      setState("in");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title={role === "driver" ? "Who's climbing?" : "Who's shooting?"} onBack={() => goBack(router, "/")}>
      <form onSubmit={submit} data-beta-private>
        <div className="mt-3">
          <FieldRow label="Name" id="beta-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          {role === "photographer" && <p className="t-foot mt-2 text-stone">{t("Drivers see your first name.")}</p>}
          <FieldRow
            label="Email"
            id="beta-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="off"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="mt-3.5">
          <Tick
            privacy
            text="I agree to how Moreeb Shots uses my data."
            checked={agree}
            onChange={(v) => (setAgree(v), track("consent_changed", { box: "beta sign-up", role, checked: v }))}
          />
        </div>
        {error && <p className="t-foot mt-3 text-alert">{t(error)}</p>}
        <button className="ios-btn mt-4" disabled={busy || name.trim().length < 2 || !emailOk || !agree}>
          {busy ? t("Saving") : t("Continue")}
        </button>
      </form>
    </Page>
  );
}
