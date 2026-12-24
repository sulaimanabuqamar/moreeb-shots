import { setTtl } from "@vercel/blob";
import { PHOTOGRAPHER_SHARE, PHOTO_ID_RE, PRICE_AED, UNSOLD_TTL_MS, normalizeCode } from "@/lib/codes";
import { payTestMode } from "@/lib/pay";
import { afterSale } from "@/lib/album";
import { UID_RE, ensureSchema, sql } from "@/lib/db";
import { json, listAll, photosFor, putOnce } from "@/lib/store";
import { spotOfCode } from "@/lib/workSpots";

// MOCK payment. No money moves and no card details are ever asked for.
export async function POST(req: Request) {
  // With the Stripe test checkout on, every purchase goes through it (see /api/pay).
  if (payTestMode) return json({ error: "Please pay with the test checkout." }, 409);
  const body = await req.json().catch(() => ({}));
  const code = normalizeCode(body?.code ?? "");
  const id = String(body?.id ?? "");
  if (!code || !PHOTO_ID_RE.test(id)) return json({ error: "Bad request." }, 400);

  const photo = (await photosFor(code)).find((p) => p.id === id);
  if (!photo) return json({ error: "Photo not found." }, 404);
  if ((await listAll(`sold/${code}/${id}__`)).length) return json({ ok: true, already: true });
  if (Date.now() - photo.uploadedAt.getTime() > UNSOLD_TTL_MS)
    return json({ error: "This photo was deleted after 24 h." }, 410);

  const share = PRICE_AED * PHOTOGRAPHER_SHARE;
  await putOnce(`sold/${code}/${id}__${photo.pid}.json`, { demo: true, priceAED: PRICE_AED, photographerShareAED: share, at: new Date().toISOString() });
  // The sale itself, as with the test checkout: the photographer sees it at once and the place gets its tick on the map.
  const uid = UID_RE.test(String(body?.uid ?? "")) ? String(body.uid) : null;
  await ensureSchema();
  await sql.query(
    `insert into ms_sales (pi, code, photo, pid, price_aed, share_aed, test, internal, spot, user_id)
     values ($1, $2, $3, $4, $5, $6, true, coalesce((select internal from beta_users where id = $8), false), $7, $8) on conflict (pi) do nothing`,
    [`demo_${code}_${id}`, code, id, photo.pid, PRICE_AED, share, await spotOfCode(code), uid],
  );
  // Bought photos (and the driver's own crops, if any) are kept 7 days from upload, then deleted.
  const all = (await listAll(`img/${code}/${id}/`)).map((b) => b.pathname);
  await setTtl(all, { ttlDays: 7 }).catch(() => {});
  // If the buyer keeps an album, the photo goes in (and is kept while it's there).
  const inAlbum = await afterSale(uid, code, id).catch(() => false);
  return json({ ok: true, inAlbum });
}
