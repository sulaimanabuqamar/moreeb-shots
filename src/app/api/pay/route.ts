import { setTtl } from "@vercel/blob";
import { PHOTOGRAPHER_SHARE, PHOTO_ID_RE, PRICE_AED, UNSOLD_TTL_MS, normalizeCode } from "@/lib/codes";
import { UID_RE, ensureSchema, sql } from "@/lib/db";
import { afterSale } from "@/lib/album";
import { payTestMode, publishableKey, stripe } from "@/lib/pay";
import { json, listAll, photosFor, putOnce } from "@/lib/store";
import { spotOfCode } from "@/lib/workSpots";

// Stripe TEST mode only (see src/lib/pay.ts). No money moves.
// GET                                   is the test checkout on, and the publishable key
// POST { action: "intent", code, id, team }   a PaymentIntent for one photo (AED price, card / Apple Pay / Google Pay);
//                                       team = a team test (?t=internal), kept out of every count
// POST { action: "done", pi }           checks the PaymentIntent with Stripe, then unlocks the photo and records the sale
export async function GET() {
  return json({ enabled: payTestMode, test: true, pk: publishableKey });
}

async function photoFor(code: string, id: string) {
  const photo = (await photosFor(code)).find((p) => p.id === id);
  if (!photo || !(photo.ready || photo.held)) return { error: "Photo not found.", status: 404 } as const;
  if (Date.now() - photo.uploadedAt.getTime() > UNSOLD_TTL_MS) return { error: "This photo was deleted after 24 h.", status: 410 } as const;
  return { photo };
}

export async function POST(req: Request) {
  if (!payTestMode) return json({ error: "Test payments are not set up." }, 503);
  const b = await req.json().catch(() => ({}));
  const action = String(b?.action ?? "");

  if (action === "intent") {
    const code = normalizeCode(String(b?.code ?? ""));
    const id = String(b?.id ?? "");
    if (!code || !PHOTO_ID_RE.test(id)) return json({ error: "Bad request." }, 400);
    const f = await photoFor(code, id);
    if ("error" in f) return json({ error: f.error }, f.status);
    if ((await listAll(`sold/${code}/${id}__`)).length) return json({ error: "Already bought.", already: true }, 409);
    const pi = await stripe().paymentIntents.create({
      amount: PRICE_AED * 100,
      currency: "aed",
      allowed_payment_method_types: ["card"],
      description: `Moreeb Shots photo for ${code} (test payment)`,
      metadata: { app: "moreeb-shots", code, photo: id, pid: f.photo.pid, team: b?.team === true ? "1" : "0" },
    });
    return json({ clientSecret: pi.client_secret });
  }

  if (action === "done") {
    const piId = String(b?.pi ?? "");
    if (!/^pi_[A-Za-z0-9]{8,64}$/.test(piId)) return json({ error: "Bad request." }, 400);
    const pi = await stripe().paymentIntents.retrieve(piId);
    const code = normalizeCode(pi.metadata?.code ?? "");
    const id = pi.metadata?.photo ?? "";
    if (pi.livemode || pi.metadata?.app !== "moreeb-shots" || !code || !PHOTO_ID_RE.test(id)) return json({ error: "Not a Moreeb Shots test payment." }, 400);
    if (pi.status !== "succeeded") return json({ error: "The payment didn't go through.", status: pi.status }, 402);
    if (pi.amount_received !== PRICE_AED * 100 || pi.currency !== "aed") return json({ error: "Wrong amount." }, 400);
    const f = await photoFor(code, id);
    if ("error" in f) return json({ error: f.error }, f.status);
    const share = PRICE_AED * PHOTOGRAPHER_SHARE;
    const team = pi.metadata?.team === "1";
    if (!(await listAll(`sold/${code}/${id}__`)).length) {
      await putOnce(`sold/${code}/${id}__${f.photo.pid}.json`, {
        test: true,
        team,
        stripe: pi.id,
        priceAED: PRICE_AED,
        photographerShareAED: share,
        at: new Date().toISOString(),
      });
      // Bought photos are kept 7 days from upload, then deleted.
      const all = (await listAll(`img/${code}/${id}/`)).map((x) => x.pathname);
      await setTtl(all, { ttlDays: 7 }).catch(() => {});
    }
    const uid = UID_RE.test(String(b?.uid ?? "")) ? String(b.uid) : null;
    await ensureSchema();
    await sql.query(
      `insert into ms_sales (pi, code, photo, pid, price_aed, share_aed, test, internal, spot, user_id) values ($1, $2, $3, $4, $5, $6, true, $7, $8, $9)
       on conflict (pi) do nothing`,
      [pi.id, code, id, f.photo.pid, PRICE_AED, share, team, await spotOfCode(code), uid],
    );
    // If the buyer keeps an album, the photo goes in (and is kept while it's there).
    const inAlbum = await afterSale(uid, code, id).catch(() => false);
    return json({ ok: true, code, id, shareAED: share, inAlbum });
  }

  return json({ error: "Unknown action." }, 400);
}
