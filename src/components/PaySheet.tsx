"use client";
// The buy sheet with Stripe in TEST mode: Apple Pay / Google Pay when the phone has them, a test card otherwise.
// No money moves. The server only unlocks the photo after Stripe confirms the test payment.
import { loadStripe, type Stripe, type StripeElements } from "@stripe/stripe-js";
import { useEffect, useRef, useState } from "react";
import { isInternal, track, uid } from "@/lib/beta";

type Props = { code: string; id: string; price: number; share: number; pk: string; onPaid: (inAlbum: boolean) => void; onClose: () => void };

const post = (body: object) =>
  fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(
    async (r) => ({ ok: r.ok, ...(await r.json().catch(() => ({}))) }),
  );

export default function PaySheet({ code, id, price, share, pk, onPaid, onClose }: Props) {
  const wallet = useRef<HTMLDivElement>(null);
  const cardBox = useRef<HTMLDivElement>(null);
  // Two separate Elements groups, so submitting Apple Pay never trips over an empty card form (and back).
  const st = useRef<{ stripe: Stripe; wallet: StripeElements; card: StripeElements } | null>(null);
  const [walletReady, setWalletReady] = useState<boolean | null>(null);
  const [showCard, setShowCard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // One payment: ask the server for a test PaymentIntent, confirm it, then let the server check it with Stripe.
  async function pay(which: "wallet" | "card") {
    const s = st.current;
    if (!s) return false;
    const elements = s[which];
    setError("");
    setBusy(true);
    try {
      const sub = await elements.submit();
      if (sub.error) throw new Error(sub.error.message);
      const intent = await post({ action: "intent", code, id, team: isInternal() });
      if (!intent.ok || !intent.clientSecret) throw new Error(intent.error || "Couldn't start the payment. Please try again.");
      const r = await s.stripe.confirmPayment({
        elements,
        clientSecret: intent.clientSecret,
        confirmParams: { return_url: `${window.location.origin}/c/${code}` },
        redirect: "if_required",
      });
      if (r.error) throw new Error(r.error.message || "The payment didn't go through.");
      const done = await post({ action: "done", pi: r.paymentIntent.id, uid: uid() });
      if (!done.ok) throw new Error(done.error || "The payment didn't go through.");
      track("buy_paid", { code, photo: id, test: true, priceAED: price });
      onPaid(!!done.inAlbum);
      return true;
    } catch (e) {
      const m = (e as Error).message;
      setError(m);
      track("buy_failed", { code, photo: id, test: true, message: m });
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let gone = false;
    (async () => {
      const stripe = await loadStripe(pk);
      if (!stripe || gone || !wallet.current) return;
      const opts = {
        mode: "payment" as const,
        amount: price * 100,
        currency: "aed",
        allowedPaymentMethodTypes: ["card"],
        appearance: { theme: "stripe" as const, variables: { colorPrimary: "#262320", borderRadius: "14px", fontSizeBase: "16px" } },
      };
      st.current = { stripe, wallet: stripe.elements(opts), card: stripe.elements(opts) };
      const ec = st.current.wallet.create("expressCheckout", {
        buttonType: { applePay: "buy", googlePay: "buy" },
        buttonHeight: 52,
        paymentMethods: { link: "never" },
      });
      ec.on("ready", (e) => setWalletReady(!!e.availablePaymentMethods && Object.values(e.availablePaymentMethods).some(Boolean)));
      ec.on("click", (e) => (track("buy_wallet_opened", { code, photo: id, test: true }), e.resolve()));
      ec.on("confirm", async (e) => {
        if (!(await pay("wallet"))) e.paymentFailed({ reason: "fail" });
      });
      ec.mount(wallet.current);
    })().catch((e) => setError((e as Error).message));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pk]);

  useEffect(() => {
    const s = st.current;
    if (!s || !cardBox.current || !(showCard || walletReady === false)) return;
    if (cardBox.current.childElementCount) return;
    s.card.create("payment", { wallets: { applePay: "never", googlePay: "never" }, layout: "tabs" }).mount(cardBox.current);
  }, [showCard, walletReady]);

  const cardOpen = showCard || walletReady === false;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-char/45" onClick={busy ? undefined : onClose}>
      <div
        className="sheet-in max-h-[92svh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-warm px-6 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="display text-[26px] leading-tight">Buy this photo</h2>
        <p className="mt-3 text-[16px] leading-relaxed">
          AED {price} for the full photo without a watermark. AED {share} goes to the young Al Dhafra photographer who shot it.
        </p>
        <p className="mt-4 border-y border-line py-3 text-[18px] font-bold">Test payment, no money moves.</p>
        <p className="mt-2 text-[14px] text-stone">Stripe test mode: Apple Pay and cards are not charged.</p>
        <div className="mt-5" ref={wallet} />
        {walletReady === null && <p className="mt-2 text-[15px] text-stone">Loading the payment…</p>}
        {walletReady && !showCard && (
          <button className="link mt-4 text-[15px]" onClick={() => setShowCard(true)}>
            Pay with a test card instead
          </button>
        )}
        <div className={cardOpen ? "mt-5" : "hidden"}>
          <p className="mb-3 text-[14px] text-stone">Test card: 4242 4242 4242 4242, any future date, any 3 digits.</p>
          <div ref={cardBox} />
          <button className="btn mt-4" disabled={busy} onClick={() => pay("card")}>
            {busy ? "Paying…" : `Pay AED ${price} (test)`}
          </button>
        </div>
        {error && <p className="mt-4 text-[15px] font-semibold text-alert">{error}</p>}
        <button className="btn-outline mt-4" disabled={busy} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
