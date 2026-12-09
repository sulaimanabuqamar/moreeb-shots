import { PRICE_AED, UNSOLD_TTL_MS, normalizeCode } from "@/lib/codes";
import { exists, json, photosFor, putOnce, soldFor } from "@/lib/store";

// Visitor: everything for one claim code. Previews only; full files need a (demo) purchase.
export async function GET(req: Request) {
  const code = normalizeCode(new URL(req.url).searchParams.get("code") ?? "");
  if (!code) return json({ exists: false });
  if (!(await exists(`codes/${code}.json`))) return json({ code, exists: false });
  await putOnce(`claims/${code}.json`, { claimedAt: new Date().toISOString() }).catch(() => {});
  const [photos, sold] = await Promise.all([photosFor(code), soldFor(code)]);
  const now = Date.now();
  const visible = photos
    .filter((p) => sold.has(p.id) || now - p.uploadedAt.getTime() < UNSOLD_TTL_MS)
    .map((p) => ({
      id: p.id,
      sold: sold.has(p.id),
      uploadedAt: p.uploadedAt.toISOString(),
      deletesAt: sold.has(p.id) ? null : new Date(p.uploadedAt.getTime() + UNSOLD_TTL_MS).toISOString(),
    }));
  return json({ code, exists: true, priceAED: PRICE_AED, demo: true, photos: visible });
}
