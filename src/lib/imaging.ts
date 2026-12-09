"use client";
// Browser-only image pipeline for the photographer. Runs entirely on the phone:
// the unblurred original never leaves the device.

import type { Boxes, Part, Rect } from "./codes";

/**
 * A region to blur. kind: face, plate, or glass (a car's windscreen and window band).
 * own: the photographer marked it as the driver's own face / plate (opt-in only; never glass).
 */
export type Box = { x: number; y: number; w: number; h: number; manual?: boolean; kind?: Part | "glass"; own?: boolean };

export const FULL_MAX = 2048; // long edge of the sold file
export const PREVIEW_MAX = 1080; // long edge of the watermarked preview
export const REVIEW_MAX = 720; // long edge shown on the review screen

const FACEAPI_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js";
const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FaceApi = any;
let faceApiPromise: Promise<FaceApi | null> | null = null;

/** Loads the open-source face detector (SSD MobileNet v1). Resolves null if it cannot load. */
export function loadFaceDetector(): Promise<FaceApi | null> {
  if (faceApiPromise) return faceApiPromise;
  faceApiPromise = new Promise<FaceApi | null>((resolve) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const ready = async () => {
      try {
        await w.faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL);
        resolve(w.faceapi);
      } catch {
        resolve(null);
      }
    };
    if (w.faceapi) return void ready();
    const s = document.createElement("script");
    s.src = FACEAPI_URL;
    s.async = true;
    s.onload = ready;
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return faceApiPromise;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function fit(w: number, h: number, max: number) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * s), h: Math.round(h * s), s };
}

function loadScript(src: string) {
  return new Promise<void>((res, rej) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => res();
    s.onerror = () => rej(new Error(`Could not load ${src}`));
    document.head.appendChild(s);
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CarModel = any;
let carPromise: Promise<CarModel | null> | null = null;

/** Loads the open-source COCO-SSD object detector (lite) to find cars. Resolves null if it cannot load. */
export function loadCarDetector(): Promise<CarModel | null> {
  if (carPromise) return carPromise;
  carPromise = (async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w = window as any;
      if (!w.tf) await loadScript("https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js");
      if (!w.cocoSsd) await loadScript("https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js");
      return await w.cocoSsd.load({ base: "lite_mobilenet_v2" });
    } catch {
      return null;
    }
  })();
  return carPromise;
}

/**
 * Finds cars and returns their window band (the top ~47% of each car: windscreen, side windows, roof line).
 * Blurring the whole band hides anyone inside, which the face detector cannot see through glass.
 */
const VEHICLES = ["car", "truck", "bus"];
const BAND_TOP = 0.02; // the band starts just above the car's box (roof rack, roof line)
const BAND = 0.47; // and covers the top 47% of it: windscreen, side windows

export async function detectGlass(src: HTMLCanvasElement, model: CarModel): Promise<Box[]> {
  const W = src.width;
  const H = src.height;
  const cars: Box[] = [];
  const run = async (c: HTMLCanvasElement, x0: number, y0: number, s: number) => {
    const found = await model.detect(c, 20, 0.4);
    for (const d of found as { class: string; bbox: number[] }[]) {
      if (!VEHICLES.includes(d.class)) continue;
      const [x, y, w, h] = d.bbox;
      cars.push({ x: x0 + x * s, y: y0 + y * s, w: w * s, h: h * s });
    }
  };
  await run(src, 0, 0, 1);
  // The lite model misses a second, smaller car further up the dune when it sees the whole photo,
  // so it also looks at four overlapping quarters (each 75% of the photo), scaled to 640 px wide.
  const tw = W * 0.75;
  const th = H * 0.75;
  const tile = canvas(640, (640 * th) / tw);
  const tctx = tile.getContext("2d")!;
  const s = tw / tile.width;
  for (const x0 of [0, W - tw]) {
    for (const y0 of [0, H - th]) {
      tctx.clearRect(0, 0, tile.width, tile.height);
      tctx.drawImage(src, x0, y0, tw, th, 0, 0, tile.width, tile.height);
      await run(tile, x0, y0, s);
    }
  }
  return mergeBoxes(cars).map((c) => ({ x: c.x, y: c.y - c.h * BAND_TOP, w: c.w, h: c.h * BAND, kind: "glass" as const }));
}

/**
 * Drops "faces" found in a car's body. The face detector reads a grille and two headlights as a face, and
 * on a dune photo it returned car-sized "faces". A face centred on a car and wider than 30% of that car
 * cannot be a person at that distance. Real occupants are covered by the window band anyway.
 */
function plausibleFaces(faces: Box[], glass: Box[]): Box[] {
  return faces.filter((f) => {
    const cx = f.x + f.w / 2;
    const cy = f.y + f.h / 2;
    return !glass.some((g) => {
      const carH = g.h / BAND;
      const carY = g.y + carH * BAND_TOP;
      return cx >= g.x && cx <= g.x + g.w && cy >= carY && cy <= carY + carH && f.w > 0.3 * g.w;
    });
  });
}

/** Decodes a photo (respecting phone rotation) into a canvas no larger than FULL_MAX. */
export async function decodeToCanvas(file: Blob, max = FULL_MAX): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const { w, h } = fit(bmp.width, bmp.height, max);
  const c = canvas(w, h);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return c;
}

/**
 * Finds faces. Runs the detector on the whole photo and on overlapping 2x2 and 3x3 tiles,
 * because a driver's face behind a windscreen is small. Over-blurring is preferred to missing a face.
 */
export async function detectFaces(src: HTMLCanvasElement, fa: FaceApi, glass: Box[] = []): Promise<Box[]> {
  const W = src.width;
  const H = src.height;
  const opts = new fa.SsdMobilenetv1Options({ minConfidence: 0.3, maxResults: 100 });
  const found: Box[] = [];
  for (const g of [1, 2, 3]) {
    const tw = Math.min(W, Math.ceil((W / g) * 1.3));
    const th = Math.min(H, Math.ceil((H / g) * 1.3));
    const tile = canvas(tw, th);
    const tctx = tile.getContext("2d")!;
    for (let i = 0; i < g; i++) {
      for (let j = 0; j < g; j++) {
        const x0 = Math.max(0, Math.min(W - tw, Math.round((i * W) / g - (tw - W / g) / 2)));
        const y0 = Math.max(0, Math.min(H - th, Math.round((j * H) / g - (th - H / g) / 2)));
        tctx.clearRect(0, 0, tw, th);
        tctx.drawImage(src, x0, y0, tw, th, 0, 0, tw, th);
        const dets = await fa.detectAllFaces(tile, opts);
        for (const d of dets) {
          const b = d.box ?? d.detection?.box;
          if (b) found.push({ x: b.x + x0, y: b.y + y0, w: b.width, h: b.height });
        }
      }
    }
  }
  return mergeBoxes(plausibleFaces(found, glass));
}

function overlap(a: Box, b: Box) {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (x * y) / Math.min(a.w * a.h, b.w * b.h);
}

function mergeBoxes(boxes: Box[]): Box[] {
  const out: Box[] = [];
  for (const b of boxes) {
    const hit = out.find((o) => overlap(o, b) > 0.3);
    if (!hit) out.push({ ...b });
    else {
      const x = Math.min(hit.x, b.x);
      const y = Math.min(hit.y, b.y);
      hit.w = Math.max(hit.x + hit.w, b.x + b.w) - x;
      hit.h = Math.max(hit.y + hit.h, b.y + b.h) - y;
      hit.x = x;
      hit.y = y;
    }
  }
  return out;
}

/** The exact rectangle a box covers once padded and clipped to the image (faces padded 40%, plates 15%). */
export function blurRect(b: Box, scale: number, W: number, H: number): Rect {
  // Detected faces get generous padding; a face the photographer tapped is already placed on it, so keep it tight
  // (it may be the driver's own face, and only that face may ever be shown).
  const pad = b.kind === "plate" ? 0.15 : b.kind === "glass" ? 0.02 : b.manual ? 0.12 : 0.4;
  const x = Math.max(0, Math.round((b.x - b.w * pad) * scale));
  const y = Math.max(0, Math.round((b.y - b.h * pad) * scale));
  const w = Math.min(W - x, Math.round(b.w * (1 + 2 * pad) * scale));
  const h = Math.min(H - y, Math.round(b.h * (1 + 2 * pad) * scale));
  return { x, y, w, h };
}

/** Heavy pixelation (about 6 blocks across the region). Not reversible. */
export function pixelate(ctx: CanvasRenderingContext2D, b: Box, scale = 1) {
  const { x, y, w, h } = blurRect(b, scale, ctx.canvas.width, ctx.canvas.height);
  if (w < 2 || h < 2) return;
  // Wide window bands get finer blocks (about 6 across their height) so they still look like a car.
  const block = b.kind === "glass" ? Math.max(6, Math.min(w, h) / 6) : Math.max(4, Math.max(w, h) / 6);
  const sw = Math.max(1, Math.round(w / block));
  const sh = Math.max(1, Math.round(h / block));
  const t = canvas(sw, sh);
  t.getContext("2d")!.drawImage(ctx.canvas, x, y, w, h, 0, 0, sw, sh);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(t, 0, 0, sw, sh, x, y, w, h);
  ctx.restore();
}

/** Draws src scaled to `max` with every box pixelated. */
export function renderBlurred(src: HTMLCanvasElement, boxes: Box[], max: number) {
  const { w, h, s } = fit(src.width, src.height, max);
  const c = canvas(w, h);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  for (const b of boxes) pixelate(ctx, b, s);
  return c;
}

export function watermark(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d")!;
  const W = c.width;
  const H = c.height;
  const fs = Math.round(Math.max(W, H) / 22);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-Math.PI / 7);
  ctx.font = `800 ${fs}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(2, fs / 14);
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  const text = "MOREEB SHOTS PREVIEW";
  const step = fs * 3.2;
  const span = Math.hypot(W, H);
  for (let y = -span / 2; y < span / 2; y += step) {
    ctx.strokeText(text, 0, y);
    ctx.fillText(text, 0, y);
  }
  ctx.restore();
  // Bottom band
  const bh = Math.round(fs * 1.6);
  ctx.fillStyle = "rgba(29,26,22,0.78)";
  ctx.fillRect(0, H - bh, W, bh);
  ctx.fillStyle = "#fff";
  ctx.font = `600 ${Math.round(fs * 0.55)}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Buy this photo to remove the watermark", W / 2, H - bh / 2);
}

export function toJpeg(c: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("Could not encode JPEG"))), "image/jpeg", quality),
  );
}

/**
 * Final files. Re-encoding through canvas also strips EXIF, including GPS location.
 * If the driver opted in, only the box(es) the photographer marked as the driver's own face / this car's plate
 * are cut out unblurred (own crops). Every other face never leaves the phone.
 */
export async function exportPhoto(original: Blob, boxes: Box[], allow: { face: boolean; plate: boolean }) {
  const src = await decodeToCanvas(original, FULL_MAX);
  const full = renderBlurred(src, boxes, FULL_MAX);
  const fullJpeg = await toJpeg(full, 0.86);
  const prev = renderBlurred(src, boxes, PREVIEW_MAX);
  watermark(prev);
  const previewJpeg = await toJpeg(prev, 0.72);

  const own: Partial<Record<Part, Blob>> = {};
  const meta: Boxes = { w: full.width, h: full.height, own: {} };
  for (const part of ["face", "plate"] as Part[]) {
    if (!allow[part]) continue;
    const b = boxes.find((x) => x.own && (x.kind ?? "face") === part);
    if (!b) continue;
    const r = blurRect(b, 1, full.width, full.height);
    if (r.w < 2 || r.h < 2) continue;
    const c = document.createElement("canvas");
    c.width = r.w;
    c.height = r.h;
    c.getContext("2d")!.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    own[part] = await toJpeg(c, 0.9);
    meta.own[part] = r;
  }
  return { fullJpeg, previewJpeg, own, meta };
}
