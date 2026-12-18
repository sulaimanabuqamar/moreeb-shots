import puppeteer from "puppeteer-core";
import { writeFileSync } from "node:fs";
const b = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const p = await b.newPage();
await p.goto("http://127.0.0.1:8767/suv.jpg");
const out = await p.evaluate(async () => {
  const img = new Image(); img.src = "/suv.jpg"; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  // sample the plate's own colour just left of the digits
  const d = g.getImageData(908, 672, 3, 3).data; const col = `rgb(${d[0]},${d[1]},${d[2]})`;
  g.save(); g.translate(930, 674); g.rotate(-0.09);
  g.fillStyle = col; g.fillRect(-21, -11, 42, 22);
  g.fillStyle = "rgba(38,35,32,0.92)"; g.font = "bold 17px Arial Narrow, Arial"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("47213", 0, 1);
  g.restore();
  // slight blur to match the photo's softness
  const c2 = document.createElement("canvas"); c2.width = c.width; c2.height = c.height;
  const g2 = c2.getContext("2d"); g2.drawImage(c, 0, 0);
  g2.save(); g2.beginPath(); g2.rect(905, 660, 50, 30); g2.clip(); g2.filter = "blur(0.3px)"; g2.drawImage(c, 0, 0); g2.restore();
  const one = c2.toDataURL("image/jpeg", 0.93);
  // two cars: a feathered, mirrored crop of the same car, smaller and further up the dune (as in earlier tests)
  const c3 = document.createElement("canvas"); c3.width = c.width; c3.height = c.height;
  const g3 = c3.getContext("2d"); g3.drawImage(c2, 0, 0);
  const cx = 600, cy = 420, cw = 520, ch = 370, k = 0.55;
  const m = document.createElement("canvas"); m.width = cw; m.height = ch;
  const gm = m.getContext("2d"); gm.drawImage(c2, cx, cy, cw, ch, 0, 0, cw, ch);
  // a different car: dark red paint, so it can't be mistaken for the customer's white one
  gm.globalCompositeOperation = "source-atop"; gm.fillStyle = "rgba(120,18,18,0.55)"; gm.globalAlpha = 1;
  { const id = gm.getImageData(0, 0, cw, ch), px = id.data;
    for (let i = 0; i < px.length; i += 4) { const r = px[i], g = px[i + 1], b = px[i + 2];
      if (r > 170 && g > 165 && b > 160 && Math.abs(r - b) < 40) { px[i] = r * 0.55; px[i + 1] = g * 0.12; px[i + 2] = b * 0.12; } }
    gm.putImageData(id, 0, 0); }
  gm.globalCompositeOperation = "destination-in";
  gm.save(); gm.translate(cw / 2, ch / 2); gm.scale(1, ch / cw);
  const rg = gm.createRadialGradient(0, 0, cw * 0.28, 0, 0, cw * 0.5); rg.addColorStop(0, "#000"); rg.addColorStop(1, "rgba(0,0,0,0)");
  gm.fillStyle = rg; gm.fillRect(-cw / 2, -cw / 2, cw, cw); gm.restore();
  g3.save(); g3.translate(260 + cw * k, 300); g3.scale(-1, 1); g3.drawImage(m, 0, 0, cw * k, ch * k); g3.restore();
  return [one, c3.toDataURL("image/jpeg", 0.93)];
});
writeFileSync("/tmp/ms_guide/suv-madeup.jpg", Buffer.from(out[0].split(",")[1], "base64"));
writeFileSync("/tmp/ms_guide/two-cars-madeup.jpg", Buffer.from(out[1].split(",")[1], "base64"));
await b.close();
console.log("ok");
