import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { makeCode, checkCode, canPickUp } from '../src/presence.mjs'

test('makeCode returns an 8-digit code and its sha256 digest', () => {
  const { code, digest } = makeCode()

  assert.match(code, /^\d{8}$/)
  assert.match(digest, /^[0-9a-f]{64}$/)
  assert.equal(digest, createHash('sha256').update(code).digest('hex'))
})

test('checkCode verifies matching values and rejects mismatches', () => {
  const { code, digest } = makeCode()
  const wrongCode = code === '00000000' ? '00000001' : '00000000'

  assert.equal(checkCode(code, digest), true)
  assert.equal(checkCode(wrongCode, digest), false)
  assert.equal(checkCode(code, '0'.repeat(64)), false)
})

test('checkCode returns false for invalid inputs', () => {
  assert.equal(checkCode(null, null), false)
  assert.equal(checkCode(undefined, '0'.repeat(64)), false)
  assert.equal(checkCode(12345678, '0'.repeat(64)), false)
  assert.equal(checkCode('12345678', null), false)
  assert.equal(checkCode('12345678', 'not-a-digest'), false)
  assert.equal(checkCode('12345678', '0'.repeat(63)), false)
})

const minute = 60 * 1000
const hour = 60 * minute
const scheduledAt = Date.UTC(2026, 0, 1, 12, 0, 0)
const slot = { scheduledAt }

test('canPickUp includes the exact window boundaries', () => {
  const opensAt = scheduledAt - 15 * minute
  const closesAt = scheduledAt + 24 * hour

  assert.equal(canPickUp(slot, opensAt - 1), false)
  assert.equal(canPickUp(slot, opensAt), true)
  assert.equal(canPickUp(slot, scheduledAt), true)
  assert.equal(canPickUp(slot, closesAt), true)
  assert.equal(canPickUp(slot, closesAt + 1), false)
})
