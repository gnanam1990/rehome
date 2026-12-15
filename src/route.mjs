export function shortestLoop(stops) {
  if (!Array.isArray(stops)) {
    throw new TypeError('stops must be an array');
  }
  if (stops.length > 7) {
    throw new RangeError('stops must contain at most 7 entries');
  }

  const seenIds = new Set();
  const ordered = [];

  for (let index = 0; index < stops.length; index += 1) {
    const stop = stops[index];

    if (stop === null || typeof stop !== 'object' || Array.isArray(stop)) {
      throw new TypeError(`stop at index ${index} must be an object`);
    }

    const { id, x, y } = stop;

    if (typeof id !== 'string' || id.trim() === '') {
      throw new TypeError(`stop at index ${index} must have a nonblank string id`);
    }
    if (seenIds.has(id)) {
      throw new TypeError(`duplicate stop id: ${id}`);
    }
    if (
      !Number.isInteger(x) ||
      x < -100 ||
      x > 100 ||
      !Number.isInteger(y) ||
      y < -100 ||
      y > 100
    ) {
      throw new RangeError(
        `stop at index ${index} must have integer coordinates from -100 to 100`,
      );
    }

    seenIds.add(id);
    ordered.push({ id, x, y });
  }

  if (ordered.length === 0) {
    return { order: [], blocks: 0 };
  }

  ordered.sort((left, right) => {
    if (left.id < right.id) return -1;
    if (left.id > right.id) return 1;
    return 0;
  });

  const used = new Array(ordered.length).fill(false);
  const path = new Array(ordered.length);
  let bestOrder = null;
  let bestBlocks = Infinity;

  const isLexicographicallyLess = (left, right) => {
    if (right === null) return true;

    const length = Math.min(left.length, right.length);
    for (let index = 0; index < length; index += 1) {
      if (left[index] < right[index]) return true;
      if (left[index] > right[index]) return false;
    }
    return left.length < right.length;
  };

  const search = (depth, blocks, previousX, previousY) => {
    if (depth === ordered.length) {
      const totalBlocks = blocks + Math.abs(previousX) + Math.abs(previousY);
      const candidateOrder = path.map((stop) => stop.id);

      if (
        totalBlocks < bestBlocks ||
        (totalBlocks === bestBlocks &&
          isLexicographicallyLess(candidateOrder, bestOrder))
      ) {
        bestBlocks = totalBlocks;
        bestOrder = candidateOrder;
      }
      return;
    }

    for (let index = 0; index < ordered.length; index += 1) {
      if (used[index]) continue;

      const stop = ordered[index];
      used[index] = true;
      path[depth] = stop;
      search(
        depth + 1,
        blocks + Math.abs(previousX - stop.x) + Math.abs(previousY - stop.y),
        stop.x,
        stop.y,
      );
      used[index] = false;
    }
  };

  search(0, 0, 0, 0);

  return { order: bestOrder, blocks: bestBlocks };
}
