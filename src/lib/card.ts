"use client";
// "My climb" share card: 1080x1920 story frame for WhatsApp / Instagram stories.

function loadImage(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function makeClimbCard(photo: Blob): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // Sky-to-sand background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#f9d9a7");
  bg.addColorStop(0.55, "#e9a35c");
  bg.addColorStop(1, "#8a4521");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Dune silhouettes
  ctx.fillStyle = "rgba(122,62,29,0.55)";
  ctx.beginPath();
  ctx.moveTo(0, 1560);
  ctx.bezierCurveTo(260, 1380, 520, 1450, 700, 1340);
  ctx.bezierCurveTo(860, 1250, 980, 1300, W, 1270);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();
  ctx.fillStyle = "rgba(74,35,15,0.75)";
  ctx.beginPath();
  ctx.moveTo(0, 1700);
  ctx.bezierCurveTo(300, 1580, 640, 1700, W, 1560);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();

  // Header
  ctx.fillStyle = "#3b1d0c";
  ctx.textAlign = "center";
  ctx.font = "700 34px system-ui, -apple-system, sans-serif";
  ctx.fillText("M Y   C L I M B", W / 2, 120);

  // Photo, cover-fit into a rounded frame
  const img = await loadImage(photo);
  const fx = 70;
  const fy = 170;
  const fw = W - 140;
  const fh = 1010;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  roundRect(ctx, fx, fy, fw, fh, 36);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, fx + 14, fy + 14, fw - 28, fh - 28, 26);
  ctx.clip();
  const s = Math.max((fw - 28) / img.width, (fh - 28) / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, fx + 14 + (fw - 28 - dw) / 2, fy + 14 + (fh - 28 - dh) / 2, dw, dh);
  ctx.restore();
  img.close();

  // Title
  ctx.fillStyle = "#2a1408";
  ctx.font = "900 112px system-ui, -apple-system, sans-serif";
  ctx.fillText("Tal Moreeb", W / 2, 1320);
  ctx.font = "600 46px system-ui, -apple-system, sans-serif";
  ctx.fillText("Liwa · Al Dhafra", W / 2, 1390);
  ctx.font = "700 52px 'Geeza Pro', 'Noto Naskh Arabic', 'Arial', sans-serif";
  ctx.direction = "rtl";
  ctx.fillText("تل مرعب · ليوا", W / 2, 1462);
  ctx.direction = "ltr";

  // Footer
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "600 30px system-ui, -apple-system, sans-serif";
  const month = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  ctx.fillText(month, W / 2, 1790);
  ctx.font = "500 26px system-ui, -apple-system, sans-serif";
  ctx.fillText("Shot by a young Al Dhafra photographer · Moreeb Shots", W / 2, 1840);

  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("Could not make the card"))), "image/jpeg", 0.9),
  );
}
