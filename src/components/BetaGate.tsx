"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isSignedUp, signUp, track, type Role } from "@/lib/beta";
import { FieldRow, Page, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";

// Before first use, drivers and photographers give a name and email (beta test). Shown in place of the screen.
export default function BetaGate({ role, children }: { role: Role; children: React.ReactNode }) {
  const [state, setState] = useState<"unknown" | "in" | "out">("unknown");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const t = useT();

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
    <Page title="Join the test" back>
      <form onSubmit={submit} data-beta-private>
        <p className="ios-intro t-body px-1 text-stone">{t("We're testing Moreeb Shots with a small group. Tell us who you are before you start.")}</p>
        <Section>
          <FieldRow label="Name" id="beta-name" autoComplete="name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
          <FieldRow
            label="Email"
            id="beta-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Section>
        <Section footer={<Link href="/privacy">{t("Privacy")}</Link>}>
          <label className="ios-row cursor-pointer items-start">
            <span className="ios-row-main">
              {role === "driver" && (
                <span className="block">{t("I agree to be photographed, for myself and everyone in my car. Photos are found only with my code.")}</span>
              )}
              <span className={role === "driver" ? "ios-row-sub mt-1 block" : "block"}>
                {t("While this test runs, Moreeb Shots records my name, email, how I use the app and any errors, to run the test.")}
              </span>
            </span>
            <input
              type="checkbox"
              className="ios-check mt-0.5"
              checked={agree}
              onChange={(e) => (setAgree(e.target.checked), track("consent_changed", { box: "beta sign-up", role, checked: e.target.checked }))}
            />
          </label>
        </Section>
        {error && <p className="t-foot mt-3 px-4 text-alert">{t(error)}</p>}
        <button className="ios-btn mt-8" disabled={busy || name.trim().length < 2 || !emailOk || !agree}>
          {busy ? t("Saving") : t("Continue")}
        </button>
      </form>
    </Page>
  );
}
