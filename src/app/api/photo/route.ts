import { get } from "@vercel/blob";
import sharp from "sharp";
import { PHOTO_ID_RE, normalizeCode, type Boxes, type Part } from "@/lib/codes";
import { listAll, readBytes, readJson } from "@/lib/store";
import { expiredUnsold } from "@/lib/expiry";

// Streams a photo out of the private store.
// preview = blurred + watermarked; full = blurred, only after the (demo) purchase.
// If the buyer chose to show their own face or plate, those marked regions are restored here, server-side.
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const code = normalizeCode(sp.get("code") ?? "");
  const id = sp.get("id") ?? "";
  const kind = sp.get("kind") === "full" ? "full" : "preview";
  if (!code || !PHOTO_ID_RE.test(id)) return new Response("Bad request", { status: 400 });

  const files = await listAll(`img/${code}/${id}/`);
  const file = files.find((b) => b.pathname.endsWith(`/${kind}.jpg`));
  if (!file) return new Response("Not found", { status: 404 });

  const sold = (await listAll(`sold/${code}/${id}__`)).length > 0;
  if (!sold && !files.some((b) => b.pathname.endsWith("/ready.json"))) return new Response("Not ready yet", { status: 404 });
  if (kind === "full" && !sold) return new Response("Buy this photo first", { status: 402 });
  if (expiredUnsold(new Date(file.uploadedAt), sold, Date.now()))
    return new Response("Deleted after 24 h", { status: 410 });

  const headers: Record<string, string> = { "content-type": "image/jpeg", "cache-control": "private, no-store" };
  if (sp.get("dl") === "1")
    headers["content-disposition"] = `attachment; filename="moreeb-shots-${code}-${id}.jpg"`;

  if (kind === "full") {
    const reveal = await readJson<Record<Part, boolean>>(`reveal/${code}/${id}.json`);
    const parts = (["face", "plate"] as Part[]).filter((p) => reveal?.[p]);
    const boxesFile = files.find((f) => f.pathname.endsWith("/boxes.json"));
    if (parts.length && boxesFile) {
      const boxes = await readJson<Boxes>(boxesFile.pathname);
      const base = await readBytes(file.pathname);
      const layers = [];
      for (const p of parts) {
        const r = boxes?.own?.[p];
        const crop = files.find((f) => f.pathname.endsWith(`/own-${p}.jpg`));
        const buf = r && crop ? await readBytes(crop.pathname) : null;
        if (r && buf) layers.push({ input: buf, left: Math.round(r.x), top: Math.round(r.y) });
      }
      if (base && layers.length) {
        const out = await sharp(base).composite(layers).jpeg({ quality: 88 }).toBuffer();
        return new Response(new Uint8Array(out), { headers });
      }
    }
  }

  // Smaller copy for the album's grid (?w=600). Bought photos only, so the watermark question doesn't arise.
  const w = Math.min(1200, Math.max(0, Number(sp.get("w")) || 0));
  if (w >= 200 && kind === "full") {
    const buf = await readBytes(file.pathname);
    if (buf) {
      const out = await sharp(buf).resize({ width: w, withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
      return new Response(new Uint8Array(out), { headers });
    }
  }

  const r = await get(file.pathname, { access: "private" });
  if (!r || !("stream" in r) || !r.stream) return new Response("Not found", { status: 404 });
  return new Response(r.stream as ReadableStream, { headers });
}
