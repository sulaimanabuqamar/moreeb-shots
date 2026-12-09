import { get } from "@vercel/blob";
import { PHOTO_ID_RE, UNSOLD_TTL_MS, normalizeCode } from "@/lib/codes";
import { listAll } from "@/lib/store";

// Streams a photo out of the private store.
// preview = watermarked; full = only after the (demo) purchase.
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
  if (kind === "full" && !sold) return new Response("Buy this photo first", { status: 402 });
  if (!sold && Date.now() - new Date(file.uploadedAt).getTime() > UNSOLD_TTL_MS)
    return new Response("Deleted after 24 h", { status: 410 });

  const r = await get(file.pathname, { access: "private" });
  if (!r || !("stream" in r) || !r.stream) return new Response("Not found", { status: 404 });
  const headers: Record<string, string> = {
    "content-type": "image/jpeg",
    "cache-control": "private, max-age=300",
  };
  if (sp.get("dl") === "1")
    headers["content-disposition"] = `attachment; filename="moreeb-shots-${code}-${id}.jpg"`;
  return new Response(r.stream as ReadableStream, { headers });
}
