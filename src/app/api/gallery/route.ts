import { PRICE_AED, UNSOLD_TTL_MS, normalizeCode } from "@/lib/codes";
import { choicesFor, json, listAll, photosFor, putOnce, readJson, soldFor } from "@/lib/store";
import { shownNow } from "@/lib/expiry";
import { spotOfCode } from "@/lib/workSpots";

// Visitor: everything for one claim code. Previews only; full files need a (demo) purchase.
export async function GET(req: Request) {
  const code = normalizeCode(new URL(req.url).searchParams.get("code") ?? "");
  if (!code) return json({ exists: false });
  const choices = await choicesFor(code);
  if (!choices) return json({ code, exists: false });
  await putOnce(`claims/${code}.json`, { claimedAt: new Date().toISOString() }).catch(() => {});
  const [photos, sold, spot] = await Promise.all([photosFor(code), soldFor(code), spotOfCode(code).catch(() => "moreeb")]);
  const now = Date.now();
  const visible = await Promise.all(
    photos
      .filter((p) => shownNow(p, sold.has(p.id), now))
      .map(async (p) => {
        const isSold = sold.has(p.id);
        let canShow = { face: false, plate: false };
        let shown = { face: false, plate: false };
        if (isSold && (choices.showFace || choices.showPlate)) {
          const files = (await listAll(`img/${code}/${p.id}/`)).map((f) => f.pathname);
          canShow = {
            face: choices.showFace && files.some((f) => f.endsWith("/own-face.jpg")),
            plate: choices.showPlate && files.some((f) => f.endsWith("/own-plate.jpg")),
          };
          const r = await readJson<{ face?: boolean; plate?: boolean }>(`reveal/${code}/${p.id}.json`);
          shown = { face: !!r?.face, plate: !!r?.plate };
        }
        return {
          id: p.id,
          sold: isSold,
          uploadedAt: p.uploadedAt.toISOString(),
          deletesAt: isSold ? null : new Date(p.uploadedAt.getTime() + UNSOLD_TTL_MS).toISOString(),
          canShow,
          shown,
        };
      }),
  );
  const waiting = photos.filter((p) => !p.ready && !p.held && !sold.has(p.id)).length;
  // Held: the job couldn't find the driver's car in the photo. Never shown, but always counted, so the driver knows.
  const held = photos.filter((p) => p.held && !p.ready && !sold.has(p.id) && now - p.uploadedAt.getTime() < UNSOLD_TTL_MS).length;
  return json({ code, exists: true, priceAED: PRICE_AED, spot, demo: true, choices, photos: visible, waiting, held });
}
