"use client";
// "My climb" story card, 1080x1920. Flat: photo, type, nothing else.

import { AR } from "./ar";
import { DEFAULT_SPOT, spotOf } from "./spots";

const WARM = "#ffffff";
const CHAR = "#262320";
const STONE = "#6f6860";
const LINE = "#e4dacb";

export async function makeClimbCard(photo: Blob, spotId?: string): Promise<Blob> {
  const spot = spotOf(spotId), home = spot.id === DEFAULT_SPOT;
  await document.fonts.ready;
  const fam = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const W = 1080;
  const H = 1920;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const font = (weight: number, size: number, wide = false) => {
    ctx.font = `${weight} ${size}px ${fam}`;
    // Archivo's width axis; ignored where unsupported.
    (ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = wide ? "expanded" : "normal";
  };

  ctx.fillStyle = WARM;
  ctx.fillRect(0, 0, W, H);

  // Photo, full-bleed, cover-fit.
  const img = await createImageBitmap(photo);
  const ph = 1260;
  const s = Math.max(W / img.width, ph / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, ph);
  ctx.clip();
  ctx.drawImage(img, (W - dw) / 2, (ph - dh) / 2, dw, dh);
  ctx.restore();
  img.close();

  const x = 80;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = CHAR;
  font(800, 124, true);
  // A longer name is set smaller, so it stays on one line.
  const wide = ctx.measureText(spot.name).width;
  if (wide > W - 2 * x) font(800, Math.floor((124 * (W - 2 * x)) / wide), true);
  ctx.textAlign = "left";
  ctx.fillText(spot.name, x, 1440);

  font(500, 44);
  ctx.fillStyle = STONE;
  ctx.fillText(home ? "Liwa, Al Dhafra" : "Al Dhafra", x, 1510);
  ctx.textAlign = "right";
  ctx.font = `600 46px 'Geeza Pro', 'Noto Naskh Arabic', ${fam}`;
  ctx.direction = "rtl";
  ctx.fillText(home ? "تل مرعب، ليوا" : AR[spot.name], W - x, 1510);
  ctx.direction = "ltr";

  ctx.fillStyle = LINE;
  ctx.fillRect(x, 1590, W - 2 * x, 3);

  ctx.textAlign = "left";
  ctx.fillStyle = CHAR;
  font(700, 40);
  const month = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  ctx.fillText(`${home ? "My climb" : "My car"}, ${month}`, x, 1700);
  font(500, 32);
  ctx.fillStyle = STONE;
  ctx.fillText("Shot by a local Al Dhafra photographer", x, 1760);
  ctx.textAlign = "right";
  font(800, 32, true);
  ctx.fillStyle = CHAR;
  ctx.fillText("Moreeb Shots", W - x, 1840);

  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't make the card."))), "image/jpeg", 0.92),
  );
}
