const LABELS = [
  (subject) =>
    `A photo of a ${subject} with possible visible structural damage such as a broken frame, crack, or bent support`,
  (subject) =>
    `A photo of a ${subject} with only surface wear such as scratches, scuffs, or a faded finish`,
  (subject) => `A photo of a ${subject} with no obvious damage`,
  (subject) => `A photo of a ${subject} where the image is unclear or too poor to assess visible damage`,
]

const MESSAGES = [
  'Possible structural damage may be visible in this photo. Please inspect the item in person before making a decision.',
  'Possible surface wear may be visible in this photo. Please inspect the item in person to confirm.',
  'No obvious damage is visible in this photo. Please inspect the item in person to confirm.',
  'This photo is not clear enough to check for damage. Please inspect the item in person or add clearer photos.',
]

const SIZE_TOLERANCE = 0.3

function normalizedText(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function field(item, names) {
  if (!item || typeof item !== 'object') return undefined
  for (const name of names) {
    const value = item[name]
    if (value !== undefined && value !== null && value !== '') return value
  }
  return undefined
}

function textField(item, names) {
  if (!item || typeof item !== 'object') return ''
  for (const name of names) {
    const text = normalizedText(item[name])
    if (text) return text
  }
  return ''
}

function pickMessage(results, labels) {
  if (!Array.isArray(results)) return MESSAGES[3]
  const scores = new Map()
  for (const result of results) {
    if (result && typeof result.label === 'string' && Number.isFinite(result.score)) {
      scores.set(result.label, result.score)
    }
  }
  let bestIndex = 3
  let bestScore = -Infinity
  for (let index = 0; index < labels.length; index += 1) {
    const score = scores.get(labels[index])
    if (score !== undefined && score > bestScore) {
      bestScore = score
      bestIndex = index
    }
  }
  return MESSAGES[bestIndex]
}

export async function inspect(file, kind, classify) {
  const subject = typeof kind === 'string' && kind.trim() ? kind.trim() : 'furniture item'
  const labels = LABELS.map((makeLabel) => makeLabel(subject))
  const blobUrl = URL.createObjectURL(file)
  try {
    const results = await classify(blobUrl, labels)
    return pickMessage(results, labels)
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
}

function isSelf(piece, entry) {
  if (entry === piece) return true
  const pieceIds = [piece?.id, piece?.listingId].filter((id) => id !== undefined && id !== null)
  const entryIds = [entry?.id, entry?.listingId].filter((id) => id !== undefined && id !== null)
  return pieceIds.some((id) => entryIds.includes(id))
}

function isUsableComparable(entry) {
  if (!entry || typeof entry !== 'object') return false
  if (
    entry.available === false ||
    entry.isAvailable === false ||
    entry.unavailable === true ||
    entry.sold === true
  )
    return false
  if (
    entry.real === false ||
    entry.isReal === false ||
    entry.mock === true ||
    entry.isMock === true ||
    entry.sample === true ||
    entry.synthetic === true
  )
    return false
  const status = normalizedText(entry.status)
  if (status && status !== 'available' && status !== 'active' && status !== 'listed') return false
  const source = normalizedText(entry.source)
  if (['mock', 'sample', 'demo', 'synthetic', 'test', 'fake'].includes(source)) return false
  return true
}

function priceOf(entry) {
  const value = field(entry, ['priceCents', 'price'])
  return Number.isInteger(value) && value > 0 ? value : null
}

function positiveNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : null
}

function dimensionProduct(value) {
  if (Array.isArray(value)) {
    const numbers = value.map(positiveNumber).filter((number) => number !== null)
    return numbers.length ? numbers.reduce((product, number) => product * number, 1) : null
  }
  if (value && typeof value === 'object') {
    const numbers = ['width', 'height', 'depth', 'length']
      .map((key) => positiveNumber(value[key]))
      .filter((number) => number !== null)
    return numbers.length ? numbers.reduce((product, number) => product * number, 1) : null
  }
  return null
}

function sizeInfo(item) {
  const raw = field(item, ['size', 'dimensions'])
  if (typeof raw === 'string') {
    const text = raw.trim()
    if (text) {
      const numeric = positiveNumber(text)
      if (numeric !== null) return { text: null, value: numeric }
      const match = text.match(/\d+(?:\.\d+)?/)
      if (match) return { text: null, value: positiveNumber(match[0]) }
      return { text: text.toLowerCase(), value: null }
    }
  }
  let value = dimensionProduct(raw)
  if (value === null) value = positiveNumber(raw)
  if (value === null) value = dimensionProduct(item)
  return { text: null, value }
}

function similarSize(piece, entry) {
  const left = sizeInfo(piece)
  const right = sizeInfo(entry)
  if (left.text !== null || right.text !== null) {
    return left.text !== null && left.text === right.text
  }
  if (left.value === null || right.value === null) return false
  return Math.abs(left.value - right.value) / Math.max(left.value, right.value) <= SIZE_TOLERANCE
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function excludeOutliers(prices) {
  const sorted = [...prices].sort((a, b) => a - b)
  const center = median(sorted)
  const deviations = sorted.map((price) => Math.abs(price - center)).sort((a, b) => a - b)
  const mad = median(deviations)
  if (mad > 0) {
    const limit = 3 * 1.4826 * mad
    return sorted.filter((price) => Math.abs(price - center) <= limit)
  }
  const limit = center * 0.5
  return sorted.filter((price) => Math.abs(price - center) <= limit)
}

export function estimate(piece, entries) {
  if (!piece || typeof piece !== 'object' || !Array.isArray(entries)) return null
  const currency = textField(piece, ['currency', 'currencyCode'])
  const kind = textField(piece, ['kind', 'category'])
  const city = textField(piece, ['city', 'location'])
  if (!currency || !kind || !city) return null
  const prices = []
  for (const entry of entries) {
    if (isSelf(piece, entry) || !isUsableComparable(entry)) continue
    if (textField(entry, ['currency', 'currencyCode']) !== currency) continue
    if (textField(entry, ['kind', 'category']) !== kind) continue
    if (textField(entry, ['city', 'location']) !== city) continue
    if (!similarSize(piece, entry)) continue
    const price = priceOf(entry)
    if (price === null) continue
    prices.push(price)
  }
  if (prices.length < 3) return null
  const kept = excludeOutliers(prices)
  if (kept.length < 3) return null
  return {
    low: kept[0],
    median: Math.round(median(kept)),
    high: kept[kept.length - 1],
    count: kept.length,
  }
}
