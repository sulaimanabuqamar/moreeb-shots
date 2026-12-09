"use client";
// "My climb" story card, 1080x1920. Flat: photo, type, nothing else.

const WARM = "#faf7f2";
const CHAR = "#262320";
const STONE = "#6f6860";
const LINE = "#e4dacb";

export async function makeClimbCard(photo: Blob): Promise<Blob> {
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
  ctx.textAlign = "left";
  ctx.fillText("Tal Moreeb", x, 1440);

  font(500, 44);
  ctx.fillStyle = STONE;
  ctx.fillText("Liwa, Al Dhafra", x, 1510);
  ctx.textAlign = "right";
  ctx.font = `600 46px 'Geeza Pro', 'Noto Naskh Arabic', ${fam}`;
  ctx.direction = "rtl";
  ctx.fillText("تل مرعب، ليوا", W - x, 1510);
  ctx.direction = "ltr";

  ctx.fillStyle = LINE;
  ctx.fillRect(x, 1590, W - 2 * x, 3);

  ctx.textAlign = "left";
  ctx.fillStyle = CHAR;
  font(700, 40);
  const month = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  ctx.fillText(`My climb, ${month}`, x, 1700);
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
