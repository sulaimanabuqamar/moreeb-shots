"use client";
// The buy sheet with Stripe in TEST mode: Apple Pay / Google Pay when the phone has them, a test card otherwise.
// No money moves. The server only unlocks the photo after Stripe confirms the test payment.
import { loadStripe, type Stripe, type StripeElements } from "@stripe/stripe-js";
import { useEffect, useRef, useState } from "react";
import { isInternal, track, uid } from "@/lib/beta";
import { Row, Section, Sheet } from "@/components/ios";
import { getLang, useT } from "@/lib/i18n";
import { isDark, onTheme } from "@/lib/theme";

type Props = { code: string; id: string; price: number; share: number; pk: string; onPaid: (inAlbum: boolean) => void; onClose: () => void };

const post = (body: object) =>
  fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(
    async (r) => ({ ok: r.ok, ...(await r.json().catch(() => ({}))) }),
  );

// Stripe draws its form in its own frame, so it is told the app's colours, font and whether it is light or dark.
const look = () => {
  const dark = isDark();
  const c = dark
    ? { main: "#dcc7a4", bg: "#26211b", text: "#f6efe4", soft: "#b9ad9d", hint: "#857a6c", line: "#574b3e", red: "#f0907c" }
    : { main: "#262320", bg: "#ffffff", text: "#262320", soft: "#6f6860", hint: "#a39a8e", line: "#d8cdbb", red: "#9b2c1c" };
  return {
    theme: (dark ? "night" : "stripe") as "night" | "stripe",
    variables: {
      colorPrimary: c.main,
      colorBackground: c.bg,
      colorText: c.text,
      colorTextSecondary: c.soft,
      colorTextPlaceholder: c.hint,
      colorDanger: c.red,
      borderRadius: "14px",
      fontSizeBase: "17px",
      fontFamily: "Archivo, Alexandria, -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    },
    rules: {
      ".Input": { border: `1px solid ${c.line}`, boxShadow: "none", backgroundColor: c.bg },
      ".Input:focus": { border: `1px solid ${c.text}`, boxShadow: "none", outline: "none" },
      ".Label": { color: c.soft, fontSize: "14px" },
    },
  };
};
const FONTS = [{ cssSrc: "https://fonts.googleapis.com/css2?family=Archivo:wght@400;600&family=Alexandria:wght@400;600&display=swap" }];
const buttonTheme = () => ({ applePay: isDark() ? "white" : "black", googlePay: isDark() ? "white" : "black" }) as const;

export default function PaySheet({ code, id, price, share, pk, onPaid, onClose }: Props) {
  const t = useT();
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
    let off = () => {};
    (async () => {
      // The app's language, and no floating Stripe test badge over the card form.
      const stripe = await loadStripe(pk, { locale: getLang(), developerTools: { assistant: { enabled: false } } });
      if (!stripe || gone || !wallet.current) return;
      const opts = {
        mode: "payment" as const,
        amount: price * 100,
        currency: "aed",
        allowedPaymentMethodTypes: ["card"],
        appearance: look(),
        fonts: FONTS,
      };
      st.current = { stripe, wallet: stripe.elements(opts), card: stripe.elements(opts) };
      const ec = st.current.wallet.create("expressCheckout", {
        buttonType: { applePay: "buy", googlePay: "buy" },
        buttonTheme: buttonTheme(),
        buttonHeight: 55,
        paymentMethods: { link: "never" },
      });
      ec.on("ready", (e) => setWalletReady(!!e.availablePaymentMethods && Object.values(e.availablePaymentMethods).some(Boolean)));
      ec.on("click", (e) => (track("buy_wallet_opened", { code, photo: id, test: true }), e.resolve()));
      ec.on("confirm", async (e) => {
        if (!(await pay("wallet"))) e.paymentFailed({ reason: "fail" });
      });
      ec.mount(wallet.current);
      // Automatic, and the phone changes while the sheet is open.
      off = onTheme(() => {
        st.current?.wallet.update({ appearance: look() });
        st.current?.card.update({ appearance: look() });
      });
    })().catch((e) => setError((e as Error).message));
    return () => {
      gone = true;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pk]);

  useEffect(() => {
    const s = st.current;
    if (!s || !cardBox.current || !(showCard || walletReady === false)) return;
    if (cardBox.current.childElementCount) return;
    s.card.create("payment", { wallets: { applePay: "never", googlePay: "never", link: "never" }, layout: "tabs" }).mount(cardBox.current);
  }, [showCard, walletReady]);

  const cardOpen = showCard || walletReady === false;

  return (
    <Sheet title="Buy this photo" closeLabel="Cancel" onClose={onClose} locked={busy}>
      <Section footer="Test payment, no money moves.">
        <Row label="Full photo, no watermark" detail={`AED ${price}`} />
        <Row label="To the Al Dhafra photographer who shot it" detail={`AED ${share}`} />
      </Section>
      <div className="mt-6" ref={wallet} />
      {walletReady === null && <p className="t-foot mt-3 text-center text-stone">{t("Loading the payment…")}</p>}
      {walletReady && !showCard && (
        <button className="ios-plain block small mt-2" onClick={() => setShowCard(true)}>
          {t("Pay with a test card instead")}
        </button>
      )}
      <div className={cardOpen ? "mt-6" : "hidden"}>
        <div ref={cardBox} />
        <p className="t-foot mt-3 text-stone">{t("Test card: 4242 4242 4242 4242, any future date, any 3 digits.")}</p>
        <button className="ios-btn mt-5" disabled={busy} onClick={() => pay("card")}>
          {busy ? t("Paying…") : t("Pay AED {price} (test)", { price })}
        </button>
      </div>
      {error && <p className="t-foot mt-3 font-semibold text-alert">{error}</p>}
      <p className="t-foot mt-4 text-center text-stone">{t("Stripe test mode: Apple Pay and cards are not charged.")}</p>
    </Sheet>
  );
}
