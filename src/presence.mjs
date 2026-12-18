import { createHash, randomInt, timingSafeEqual } from 'node:crypto'

const EARLY_MS = 15 * 60 * 1000
const LATE_MS = 24 * 60 * 60 * 1000

export function makeCode() {
  const code = String(randomInt(0, 100_000_000)).padStart(8, '0')
  const digest = createHash('sha256').update(code).digest('hex')
  return { code, digest }
}

export function checkCode(code, digest) {
  const codeText = typeof code === 'string' ? code : ''
  const digestText = typeof digest === 'string' ? digest : ''
  const validDigest = /^[0-9a-f]{64}$/i.test(digestText)

  const expected = createHash('sha256').update(codeText).digest()
  const actual = Buffer.alloc(32)
  if (validDigest) actual.write(digestText, 'hex')

  const matches = timingSafeEqual(expected, actual)
  return typeof code === 'string' && validDigest && matches
}

export function canPickUp(slot, now = Date.now()) {
  const scheduledAt = slot?.scheduledAt
  if (!Number.isFinite(scheduledAt) || !Number.isFinite(now)) return false
  return now >= scheduledAt - EARLY_MS && now <= scheduledAt + LATE_MS
}
