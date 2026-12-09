import { PHOTOGRAPHER_SHARE, PID_RE, PRICE_AED, SOLD_RE, UPLOAD_RE } from "@/lib/codes";
import { json, listAll } from "@/lib/store";

// One photographer's demo earnings. Photographers are anonymous IDs (P-XXXXXX), no names.
export async function GET(req: Request) {
  const pid = new URL(req.url).searchParams.get("pid") ?? "";
  if (!PID_RE.test(pid)) return json({ error: "Bad photographer ID." }, 400);
  const [sold, uploads] = await Promise.all([listAll("sold/"), listAll("uploads/")]);
  const mine = sold
    .filter((b) => b.pathname.match(SOLD_RE)?.[3] === pid)
    .map((b) => ({ at: new Date(b.uploadedAt).toISOString(), code: b.pathname.match(SOLD_RE)![1] }))
    .sort((a, b) => b.at.localeCompare(a.at));
  const uploaded = uploads.filter((b) => b.pathname.match(UPLOAD_RE)?.[3] === pid).length;
  return json({
    demo: true,
    pid,
    photosUploaded: uploaded,
    photosSold: mine.length,
    grossAED: mine.length * PRICE_AED,
    earnedAED: mine.length * PRICE_AED * PHOTOGRAPHER_SHARE,
    priceAED: PRICE_AED,
    share: PHOTOGRAPHER_SHARE,
    sales: mine,
  });
}
