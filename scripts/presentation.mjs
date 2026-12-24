// Puts the pitch deck on the site at /presentation: copies docs/deck to public/presentation.
// Run it after every change to the deck, before a deploy: node scripts/presentation.mjs
import fs from "node:fs";
import path from "node:path";
const FROM = "docs/deck/", TO = "public/presentation/";
let html = fs.readFileSync(FROM + "deck.html", "utf8");
const swap = (a, b) => { if (html.split(a).length !== 2) throw new Error("not found once: " + a); html = html.replace(a, b); };
swap("<head>", '<head>\n<meta name="robots" content="noindex">');
fs.rmSync(TO, { recursive: true, force: true });
// A phone has no arrow keys: a tap goes forward, a swipe to the right goes back.
swap("</body>", `<script>
let x0 = 0;
addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
addEventListener("touchend", (e) => {
  if (e.touches.length) return;
  e.preventDefault();
  const back = e.changedTouches[0].clientX - x0 > 60;
  dispatchEvent(new KeyboardEvent("keydown", { key: back ? "ArrowLeft" : "ArrowRight" }));
}, { passive: false });
</script>
</body>`);
const files = new Set([...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/(?:src|poster)="([^"#:]+)"|url\(["']?(img\/[^"')]+)["']?\)/g)].map((m) => m[1] ?? m[2]));
for (const f of files) { fs.mkdirSync(path.dirname(TO + f), { recursive: true }); fs.copyFileSync(FROM + f, TO + f); }
fs.cpSync(FROM + "fonts", TO + "fonts", { recursive: true });
fs.writeFileSync(TO + "deck.html", html);
console.log(files.size + 1, "files and the fonts in", TO);
