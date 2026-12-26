import { albumOf } from "@/lib/album";
import { bookingOf, bookingsOf } from "@/lib/bookings";
import { PRICE_AED, normalizeCode } from "@/lib/codes";
import { addDays, dubaiToday } from "@/lib/days";
import { galleryOf, type Gallery, type GalleryPhoto } from "@/lib/gallery";
import { takerNames } from "@/lib/jobs";
import { DEFAULT_SPOT, spotOf } from "@/lib/spots";
import { json, putOnce, readJson } from "@/lib/store";
import { codesIn, signedUp } from "@/lib/users";
import { spotOfCode } from "@/lib/workSpots";

// The driver's photos: waiting to be bought and bought, by day. Previews only until a photo is bought (see /api/photo).
// GET ?uid&codes    every booking of the last days, and the album
// GET ?uid&b=12     the photos of one booking
// GET ?code=MS-7KQ2 an old link to one code's photos
// by = the photographer's first name, only when more than one sent photos: then the driver sees whose photo they are buying.
type Shown = Omit<GalleryPhoto, "pid"> & { code: string; inAlbum: boolean; by: string };
type Group = { code: string; day: string; part: string; spot: string; waiting: number; held: number; photos: Shown[] };

async function group(code: string, b: { day: string; part: string; spot: string }, g: Gallery, kept: Set<string>): Promise<Group> {
  const names = new Set(g.photos.map((p) => p.pid)).size > 1 ? await takerNames(code) : null;
  return {
    code, day: b.day, part: b.part, spot: spotOf(b.spot).id, waiting: g.waiting, held: g.held,
    photos: g.photos.map(({ pid, ...p }) => ({ ...p, code, inAlbum: kept.has(`${code}/${p.id}`), by: names?.get(pid) ?? "" })),
  };
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const uid = q.get("uid") ?? "", b = q.get("b"), known = await signedUp(uid);
  const album = known ? await albumOf(uid) : { consent: false, photos: [] };
  const kept = new Set(album.photos.map((p) => `${p.code}/${p.id}`));
  const answer = (groups: Group[]) => json({ price: PRICE_AED, keep: album.consent, groups });
  const opened = (code: string) => putOnce(`claims/${code}.json`, { claimedAt: new Date().toISOString() }).catch(() => {});

  if (q.has("code")) {
    const code = normalizeCode(q.get("code") ?? "");
    const agreed = code ? await readJson<{ consentAt?: string }>(`codes/${code}.json`) : null;
    if (!agreed) return json({ error: "We couldn't find these photos." }, 404);
    const [g, spot] = await Promise.all([galleryOf(code), spotOfCode(code).catch(() => DEFAULT_SPOT), opened(code)]);
    return answer([await group(code, { day: dubaiToday(Date.parse(agreed.consentAt ?? "") || Date.now()), part: "Now", spot }, g, kept)]);
  }
  if (!known) return json({ error: "Sign up first." }, 401);
  const codes = codesIn(q.get("codes"));
  if (b !== null) {
    const one = await bookingOf(uid, b, codes);
    if (!one?.code) return json({ error: "We couldn't find this booking." }, 404);
    const [g] = await Promise.all([galleryOf(one.code), opened(one.code)]);
    return answer([await group(one.code, one, g, kept)]);
  }

  // Bought photos leave the store after 7 days unless they are in the album, so older bookings have nothing more to show.
  const since = addDays(dubaiToday(), -9);
  const recent = (await bookingsOf(uid, codes)).filter((x) => x.code && x.day >= since && (x.photos || x.ready || x.waiting || x.held)).slice(0, 20);
  const groups = await Promise.all(recent.map(async (x) => group(x.code!, x, await galleryOf(x.code!), kept)));
  const shown = new Set(groups.flatMap((g) => g.photos.map((p) => `${g.code}/${p.id}`)));
  for (const p of album.photos) {
    if (shown.has(`${p.code}/${p.id}`)) continue;
    const photo = { id: String(p.id), code: String(p.code), sold: true, uploadedAt: "", deletesAt: null, asShot: false, inAlbum: true, by: "" };
    const at = groups.find((g) => g.day === p.climbOn && g.spot === p.spot);
    if (at) at.photos.push(photo);
    else groups.push({ code: String(p.code), day: String(p.climbOn), part: "", spot: spotOf(p.spot).id, waiting: 0, held: 0, photos: [photo] });
  }
  return answer(groups.filter((g) => g.photos.length || g.waiting || g.held).sort((x, y) => y.day.localeCompare(x.day)));
}
