// Server-only helpers around the private Vercel Blob store.
import { get, head, list, put, BlobNotFoundError, type ListBlobResultBlob } from "@vercel/blob";
import { MARK_RE, PHOTO_PATH_RE, SOLD_RE, type Choices } from "./codes";

export async function exists(pathname: string): Promise<boolean> {
  try {
    await head(pathname);
    return true;
  } catch (e) {
    if (e instanceof BlobNotFoundError) return false;
    throw e;
  }
}

export async function listAll(prefix: string): Promise<ListBlobResultBlob[]> {
  const out: ListBlobResultBlob[] = [];
  let cursor: string | undefined;
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}

/** Write a small JSON record once. Returns false if it already exists. */
export async function putOnce(pathname: string, data: unknown): Promise<boolean> {
  if (await exists(pathname)) return false;
  await put(pathname, JSON.stringify(data), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: false,
  });
  return true;
}

export type Photo = {
  id: string;
  pid: string;
  uploadedAt: Date;
  preview?: string;
  full?: string;
  ready?: boolean; // the erase job erased the other cars (ready.json)
  held?: boolean; // the job couldn't recognise the customer's car (held.json): nothing was erased, and the driver gets the photo as it was taken
};

export async function photosFor(code: string): Promise<Photo[]> {
  const blobs = await listAll(`img/${code}/`);
  const map = new Map<string, Photo>();
  for (const b of blobs) {
    const mk = b.pathname.match(MARK_RE);
    if (mk) {
      const e = map.get(mk[2]) ?? { id: mk[2], pid: mk[3], uploadedAt: new Date(b.uploadedAt) };
      if (mk[4] === "ready") e.ready = true;
      else e.held = true;
      map.set(mk[2], e);
      continue;
    }
    const m = b.pathname.match(PHOTO_PATH_RE);
    if (!m) continue;
    const [, , id, pid, kind] = m;
    const e = map.get(id) ?? { id, pid, uploadedAt: new Date(b.uploadedAt) };
    if (kind === "preview") e.preview = b.pathname;
    else e.full = b.pathname;
    // After the erase job both files are rewritten, so this is the time the photo became ready.
    if (!e.preview || !e.full || new Date(b.uploadedAt) < e.uploadedAt) e.uploadedAt = new Date(b.uploadedAt);
    map.set(id, e);
  }
  return [...map.values()]
    .filter((p) => p.preview && p.full)
    .sort((a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime());
}

export async function soldFor(code: string): Promise<Map<string, { pid: string; at: Date }>> {
  const blobs = await listAll(`sold/${code}/`);
  const m = new Map<string, { pid: string; at: Date }>();
  for (const b of blobs) {
    const r = b.pathname.match(SOLD_RE);
    if (r) m.set(r[2], { pid: r[3], at: new Date(b.uploadedAt) });
  }
  return m;
}

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

export async function readBytes(pathname: string): Promise<Buffer | null> {
  const r = await get(pathname, { access: "private", useCache: false }).catch(() => null);
  if (!r || !("stream" in r) || !r.stream) return null;
  return Buffer.from(await new Response(r.stream as ReadableStream).arrayBuffer());
}

export async function readJson<T>(pathname: string): Promise<T | null> {
  const b = await readBytes(pathname);
  if (!b) return null;
  try {
    return JSON.parse(b.toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** The driver's choices recorded with their code (older codes have none = everything blurred). */
export async function choicesFor(code: string): Promise<Choices | null> {
  const r = await readJson<Partial<Choices>>(`codes/${code}.json`);
  if (!r) return null;
  return { showFace: r.showFace === true, showPlate: r.showPlate === true };
}
