// Where the driver's number plate is in a processed photo (found by the erase job, kept in ready.json),
// and the blurred copy used only for shared links. The driver's own photo and download are never changed.
import sharp from "sharp";
import { listAll, readJson } from "./store";

export type PlateBox = [number, number, number, number]; // x0, y0, x1, y1 as fractions of the photo

/** The plates found on the driver's car: [] = none found, null = this photo was processed before plates were looked for. */
export async function platesFor(code: string, id: string): Promise<PlateBox[] | null> {
  const ready = (await listAll(`img/${code}/${id}/`)).find((b) => b.pathname.endsWith("/ready.json"));
  if (!ready) return null;
  const r = await readJson<{ plates?: unknown }>(ready.pathname);
  if (!r || !Array.isArray(r.plates)) return null;
  return r.plates.filter((b): b is PlateBox => Array.isArray(b) && b.length === 4 && b.every((v) => typeof v === "number"));
}

/** Pixelates each plate (with a margin) so it can't be read, then softens the blocks. */
export async function hidePlates(buf: Buffer, boxes: PlateBox[]): Promise<Buffer> {
  const { width: W = 0, height: H = 0 } = await sharp(buf).metadata();
  if (!W || !H || !boxes.length) return buf;
  const layers = [];
  for (const [fx0, fy0, fx1, fy1] of boxes) {
    const w0 = (fx1 - fx0) * W, h0 = (fy1 - fy0) * H;
    const mx = w0 * 0.25, my = h0 * 0.35;
    const left = Math.max(0, Math.floor(fx0 * W - mx)), top = Math.max(0, Math.floor(fy0 * H - my));
    const width = Math.min(W - left, Math.ceil(w0 + 2 * mx)), height = Math.min(H - top, Math.ceil(h0 + 2 * my));
    if (width < 2 || height < 2) continue;
    const cols = Math.max(2, Math.min(6, Math.round(width / 6)));
    const rows = Math.max(2, Math.round((cols * height) / width));
    const small = await sharp(buf).extract({ left, top, width, height }).resize(cols, rows, { fit: "fill" }).toBuffer();
    const input = await sharp(small).resize(width, height, { fit: "fill", kernel: "nearest" }).blur(Math.max(1, Math.min(width, height) / 10)).toBuffer();
    layers.push({ input, left, top });
  }
  return layers.length ? sharp(buf).composite(layers).toBuffer() : buf;
}
