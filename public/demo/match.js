const positive = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0
const clean = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '')

export function roomFit(item, space) {
  if (
    ![item?.width, item?.depth, item?.height, space?.width, space?.depth, space?.height].every(positive)
  ) {
    return 'invalid'
  }
  if (item.height > space.height) return 'tall'
  if (item.width <= space.width && item.depth <= space.depth) return 'fits'
  if (item.depth <= space.width && item.width <= space.depth) return 'rotate'
  return 'large'
}

export function selectPieces(items, filters = {}) {
  const category = clean(filters?.category)
  const city = clean(filters?.city)
  const words = clean(filters?.query).split(/\s+/).filter(Boolean)
  const space = filters?.space

  return items.filter((item) => {
    if (category && clean(item.category) !== category) return false
    if (city && clean(item.city) !== city) return false
    if (filters?.free === true && item.price !== 0) return false
    if (words.length) {
      const fields = [item.title, item.city, item.category].map(clean)
      if (!words.every((word) => fields.some((field) => field.includes(word)))) return false
    }
    if (space != null) {
      const fit = roomFit(item, space)
      if (fit !== 'fits' && fit !== 'rotate') return false
    }
    return true
  })
}
