import test from 'node:test';
import assert from 'node:assert/strict';
import { solve } from '../src/solver.mjs';
const mkHomes = () => [['A', 140, 'M'], ['B', 120, 'S'], ['C', 100, null]].map(([id, width, current]) => ({ id, width, depth: 60, current }));
const ids = ['A', 'B', 'C'];
function brute(hs, ds, locked) {
  let best = 0;
  const rec = (i, used) => {
    if (i === hs.length) {
      if (hs.every((h, j) => h.current === null || used[j] !== null))
        best = Math.max(best, used.filter((d) => d !== null).length);
      return;
    }
    const h = hs[i];
    if (locked.includes(h.id)) {
      if (h.current === null || !used.includes(h.current)) rec(i + 1, [...used, h.current]);
      return;
    }
    rec(i + 1, [...used, null]);
    for (const d of ds) if (!used.includes(d.id) && d.width <= h.width) rec(i + 1, [...used, d.id]);
  };
  rec(0, []);
  return best;
}
for (let w = 90; w <= 150; w++)
  for (let mask = 0; mask < 8; mask++) {
    const locked = ids.filter((_, i) => mask & (1 << i));
    test(`w${w} lock ${locked.join('') || '-'}`, () => {
      const homes = mkHomes();
      const items = ['M', 'S', 'L'].map((id, i) => ({ id, width: [120, 100, w][i], depth: 60 }));
      const expected = brute(homes, items, locked);
      const { allocation: d, served } = solve(homes, items, locked);
      assert.equal(served, expected);
      assert.equal(d.length, homes.length);
      homes.forEach((h, i) => {
        if (locked.includes(h.id)) assert.equal(d[i], h.current);
        if (h.current !== null) assert.notEqual(d[i], null);
        if (d[i] !== null) assert.ok(items.some((x) => x.id === d[i] && x.width <= h.width));
      });
      const picked = d.filter((x) => x !== null);
      assert.equal(new Set(picked).size, picked.length);
      assert.equal(picked.length, served);
    });
  }
