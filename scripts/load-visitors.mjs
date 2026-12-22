// N visitors open (each path in turn) the live site at the same moment: each loads the page and every script, style and font it needs,
// then the first API call a driver makes. Prints status counts and times. Usage: node scripts/load-visitors.mjs 30 / /driver/new
const BASE = process.env.SITE || "https://moreeb-shots.abuqamar.dev";
const N = +(process.argv[2] || 30), PATHS = process.argv.slice(3).length ? process.argv.slice(3) : ["/"];
let PATH = "/";
async function visit() {
  const t0 = Date.now(); const codes = []; let bytes = 0;
  const r = await fetch(BASE + PATH + "?t=internal", { signal: AbortSignal.timeout(30000), headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) MoreebLoadTest" } });
  const html = await r.text(); codes.push(r.status); bytes += html.length;
  const assets = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/[^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&")))];
  await Promise.all(assets.map(async (a) => { const x = await fetch(BASE + a, { signal: AbortSignal.timeout(30000) }); codes.push(x.status); bytes += (await x.arrayBuffer()).byteLength; }));
  return { ms: Date.now() - t0, codes, bytes, assets: assets.length };
}
for (PATH of PATHS) {
const t0 = Date.now();
  const res = await Promise.allSettled(Array.from({ length: N }, visit));
  const errors = res.filter((r) => r.status === "rejected").map((r) => String(r.reason?.cause?.code || r.reason?.name || r.reason).slice(0, 60));
  const ok = res.filter((r) => r.status === "fulfilled").map((r) => r.value);
  const all = ok.flatMap((v) => v.codes); const count = {}; for (const c of all) count[c] = (count[c] || 0) + 1;
  const ms = ok.map((v) => v.ms).sort((a, b) => a - b);
  console.log(JSON.stringify({ path: PATH, visitors: N, failed: res.length - ok.length, errors: [...new Set(errors)], statuses: count, assetsPerPage: ok[0]?.assets,
    kbPerVisit: Math.round((ok[0]?.bytes || 0) / 1024), medianS: (ms[Math.floor(ms.length / 2)] / 1000).toFixed(2), slowestS: (ms.at(-1) / 1000).toFixed(2), wallS: ((Date.now() - t0) / 1000).toFixed(2) }));
}
