const R = 6371,
  rad = (d) => (d * Math.PI) / 180
export function km(a, b) {
  const dLat = rad(b.lat - a.lat),
    dLon = rad(b.lon - a.lon)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)))
}
export function orderStops(start, stops) {
  const left = stops.slice(),
    order = []
  let at = start
  while (left.length) {
    let best = 0
    for (let i = 1; i < left.length; i++) if (km(at, left[i]) < km(at, left[best])) best = i
    at = left.splice(best, 1)[0]
    order.push(at)
  }
  for (let changed = true; changed; ) {
    changed = false
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const a = i ? order[i - 1] : start,
          b = order[j + 1]
        const before = km(a, order[i]) + (b ? km(order[j], b) : 0)
        const after = km(a, order[j]) + (b ? km(order[i], b) : 0)
        if (after < before - 1e-12) {
          for (let l = i, r = j; l < r; l++, r--) [order[l], order[r]] = [order[r], order[l]]
          changed = true
        }
      }
    }
  }
  return order
}
