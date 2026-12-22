// Server only. Payments go through Stripe in TEST mode: no money moves.
// Live keys are refused, so this code can never take a real payment.
import Stripe from "stripe";

const sk = process.env.STRIPE_SECRET_KEY || "";
const pk = process.env.STRIPE_PUBLISHABLE_KEY || "";

/** Only Stripe test keys are accepted; any live key turns the checkout off. */
export const isTestKeys = (secret: string, publishable: string) => /^(sk|rk)_test_/.test(secret) && /^pk_test_/.test(publishable);
export const payTestMode = isTestKeys(sk, pk);
export const publishableKey = payTestMode ? pk : null;

let client: Stripe | null = null;
export function stripe() {
  if (!payTestMode) throw new Error("Stripe test keys are not set.");
  return (client ??= new Stripe(sk));
}
