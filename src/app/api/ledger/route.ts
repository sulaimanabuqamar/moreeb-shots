import { PHOTOGRAPHER_SHARE, PID_RE, PRICE_AED, SOLD_RE, UPLOAD_RE } from "@/lib/codes";
import { carName } from "@/lib/car";
import { ensureSchema, sql } from "@/lib/db";
import { json, listAll } from "@/lib/store";
import { DEFAULT_SPOT } from "@/lib/spots";

// One photographer's earnings: test payments, no money moves. Each sale shows the car, the place and the time.
export async function GET(req: Request) {
  const pid = new URL(req.url).searchParams.get("pid") ?? "";
  if (!PID_RE.test(pid)) return json({ error: "Bad request." }, 400);
  await ensureSchema();
  const [sold, uploads] = await Promise.all([listAll("sold/"), listAll("uploads/")]);
  const mine = sold.filter((b) => b.pathname.match(SOLD_RE)?.[3] === pid).map((b) => ({ at: new Date(b.uploadedAt).toISOString(), code: b.pathname.match(SOLD_RE)![1] }));
  const cars = (await sql.query(
    `select c.code, coalesce(b.colour, r.colour, '') as colour, coalesce(b.model, r.model, '') as model, coalesce(b.spot, r.spot, '${DEFAULT_SPOT}') as spot
     from unnest($1::text[]) as c(code) left join ms_bookings b on b.code = c.code left join ms_requests r on r.code = c.code`,
    [[...new Set(mine.map((m) => m.code))]],
  )) as { code: string; colour: string; model: string; spot: string }[];
  const uploaded = uploads.filter((b) => b.pathname.match(UPLOAD_RE)?.[3] === pid).length;
  return json({
    photosUploaded: uploaded,
    photosSold: mine.length,
    earnedAED: mine.length * PRICE_AED * PHOTOGRAPHER_SHARE,
    priceAED: PRICE_AED,
    share: PHOTOGRAPHER_SHARE,
    sales: mine
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((m) => {
        const c = cars.find((x) => x.code === m.code);
        return { at: m.at, car: c ? carName(c) : "", spot: c?.spot ?? DEFAULT_SPOT };
      }),
  });
}
