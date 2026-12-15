import { solve } from './solver.mjs';

export function suggest(homes, items, locked = []) {
  const current = solve(homes, items, locked);
  const furnished = homes.filter((home) => home.current !== null).length;

  if (current.served > furnished) return null;

  const proposed = items[items.length - 1];
  if (!proposed) return null;

  let best = null;
  let bestReduction = Infinity;
  const seen = new Set();

  for (const home of homes) {
    const width = Math.min(proposed.width, home.width);
    const depth = Math.min(proposed.depth, home.depth);
    const reduction =
      proposed.width - width + (proposed.depth - depth);

    if (width < 30 || depth < 30 || reduction <= 0) continue;

    const key = `${width}x${depth}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const candidate = { ...proposed, width, depth };
    const candidateItems = items.slice(0, -1).concat(candidate);
    const result = solve(homes, candidateItems, locked);

    if (result.served === furnished + 1 && reduction < bestReduction) {
      best = { width, depth };
      bestReduction = reduction;
    }
  }

  return best;
}
