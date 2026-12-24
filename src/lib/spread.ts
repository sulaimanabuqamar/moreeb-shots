// Where the names on the map go: each beside its pin, moved up or down only as far as needed so that no two are closer than `gap`.
/** `want` = the height each name would like (its pin). Returns the heights they get, in the same order. */
export function spread(want: number[], gap: number, max = Infinity): number[] {
  const order = want.map((_, i) => i).sort((a, b) => want[a] - want[b] || a - b);
  // Names that would touch become one block, centred on the middle of its pins.
  const blocks: { of: number[]; top: number }[] = [];
  const place = (of: number[]) => ({ of, top: Math.min(of.reduce((s, i, k) => s + want[i] - k * gap, 0) / of.length, max - (of.length - 1) * gap) });
  for (const i of order) {
    let b = place([i]);
    for (let p = blocks.at(-1); p && p.top + p.of.length * gap > b.top; p = blocks.at(-1)) {
      blocks.pop();
      b = place([...p.of, ...b.of]);
    }
    blocks.push(b);
  }
  const out: number[] = [];
  for (const b of blocks) b.of.forEach((i, k) => (out[i] = b.top + k * gap));
  return out;
}
