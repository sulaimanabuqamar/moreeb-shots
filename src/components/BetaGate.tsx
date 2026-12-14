"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isSignedUp, signUp, track, type Role } from "@/lib/beta";

// Before first use, drivers and photographers give a name and email (beta test). Shown in place of the screen.
export default function BetaGate({ role, children }: { role: Role; children: React.ReactNode }) {
  const [state, setState] = useState<"unknown" | "in" | "out">("unknown");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    <form onSubmit={submit} data-beta-private>
      <h1 className="display text-[34px] leading-none">Join the test</h1>
      <p className="mt-5 text-[17px] leading-relaxed">
        We&apos;re testing Moreeb Shots with a small group. Tell us who you are before you start.
      </p>
      <label htmlFor="beta-name" className="mt-8 block text-[15px] text-stone">
        Your name
      </label>
      <input id="beta-name" className="input mt-2" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      <label htmlFor="beta-email" className="mt-5 block text-[15px] text-stone">
        Your email
      </label>
      <input
        id="beta-email"
        className="input mt-2"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="off"
        spellCheck={false}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <label className="panel mt-6 flex cursor-pointer items-start gap-4">
        <input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-[#262320]" checked={agree} onChange={(e) => (setAgree(e.target.checked), track("consent_changed", { box: "beta sign-up", role, checked: e.target.checked }))} />
        <span className="text-[16px] leading-snug">
          {role === "driver" &&
            "I agree to be photographed, for myself and everyone in my car. Photos are found only with my code. "}
          While this test runs, Moreeb Shots records my name, email, how I use the app and any errors, to run the test.{" "}
          <Link href="/privacy" className="link text-stone">
            Privacy
          </Link>
        </span>
      </label>
      {error && <p className="mt-4 text-[15px] text-alert">{error}</p>}
      <button className="btn mt-6" disabled={busy || name.trim().length < 2 || !emailOk || !agree}>
        {busy ? "Saving" : "Continue"}
      </button>
    </form>
  );
}
