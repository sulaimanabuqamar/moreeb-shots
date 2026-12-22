// Plates on shared photos: the plate area is made unreadable, the rest of the photo is untouched.
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { hidePlates } from "../src/lib/plates";

async function photo() {
  // 400x200 grey photo with a black-and-white striped "plate" at x 150-250, y 80-120.
  const W = 400, H = 200;
  const px = Buffer.alloc(W * H * 3, 128);
  for (let y = 80; y < 120; y++) for (let x = 150; x < 250; x++) px.fill(Math.floor(x / 4) % 2 ? 255 : 0, (y * W + x) * 3, (y * W + x) * 3 + 3);
  return sharp(px, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
}
async function stripes(buf: Buffer, left: number, top: number, width: number, height: number) {
  const { data } = await sharp(buf).removeAlpha().extract({ left, top, width, height }).raw().toBuffer({ resolveWithObject: true });
  let jumps = 0;
  for (let i = 3; i < data.length; i += 3) if (Math.abs(data[i] - data[i - 3]) > 100) jumps++;
  return jumps;
}

test("the plate's stripes are gone, the rest is untouched", async () => {
  const src = await photo();
  const out = await hidePlates(src, [[150 / 400, 80 / 200, 250 / 400, 120 / 200]]);
  assert.ok((await stripes(src, 150, 80, 100, 40)) > 500);
  assert.ok((await stripes(out, 150, 80, 100, 40)) < 20, "plate still readable");
  const a = await sharp(src).removeAlpha().extract({ left: 0, top: 0, width: 60, height: 60 }).raw().toBuffer();
  const b = await sharp(out).removeAlpha().extract({ left: 0, top: 0, width: 60, height: 60 }).raw().toBuffer();
  assert.deepEqual(a, b);
});

test("no plate found: the photo comes back unchanged", async () => {
  const src = await photo();
  assert.equal(await hidePlates(src, []), src);
});
