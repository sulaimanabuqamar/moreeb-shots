import { PHOTOGRAPHER_SHARE, PRICE_AED, PHOTO_PATH_RE, UPLOAD_RE } from "@/lib/codes";
import { connection } from "next/server";
import { json, listAll } from "@/lib/store";

// Aggregate counts only. No codes, no photos.
export async function GET() {
  await connection(); // always live, never prerendered
  const [codes, claims, uploads, imgs, sold, photographerCodes] = await Promise.all([
    listAll("codes/"),
    listAll("claims/"),
    listAll("uploads/"),
    listAll("img/"),
    listAll("sold/"),
    listAll("photographers/"),
  ]);
  const live = imgs.filter((b) => b.pathname.match(PHOTO_PATH_RE)?.[4] === "preview");
  const photographers = new Set(uploads.map((b) => b.pathname.match(UPLOAD_RE)?.[3]).filter(Boolean));
  const codesWithPhotos = new Set(uploads.map((b) => b.pathname.match(UPLOAD_RE)?.[1]).filter(Boolean));
  return json({
    demo: true,
    optIns: codes.length,
    carsPhotographed: codesWithPhotos.size,
    claims: claims.length,
    photosUploaded: uploads.length,
    photosLiveNow: live.length,
    photosSold: sold.length,
    photographersRegistered: photographerCodes.length,
    activePhotographers: photographers.size,
    grossAED: sold.length * PRICE_AED,
    toPhotographersAED: sold.length * PRICE_AED * PHOTOGRAPHER_SHARE,
    platformAED: Math.round(sold.length * PRICE_AED * (1 - PHOTOGRAPHER_SHARE) * 100) / 100,
    at: new Date().toISOString(),
  });
}
