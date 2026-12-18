import test from 'node:test'
import assert from 'node:assert/strict'
import { estimate, inspect } from '../public/community/signals.js'

const image = new Blob(['image'], { type: 'image/jpeg' })

function withMockObjectUrl(url, run) {
  const create = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
  const revoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
  const events = []
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: (file) => {
      events.push(['create', file])
      return url
    },
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: (value) => {
      events.push(['revoke', value])
    },
  })
  return Promise.resolve()
    .then(() => run(events))
    .finally(() => {
      if (create) Object.defineProperty(URL, 'createObjectURL', create)
      else delete URL.createObjectURL
      if (revoke) Object.defineProperty(URL, 'revokeObjectURL', revoke)
      else delete URL.revokeObjectURL
    })
}

test('inspect sends contrasting labels and revokes the object URL', async () => {
  await withMockObjectUrl('blob:photo', async (events) => {
    let labels
    const message = await inspect(image, 'chair', async (blobUrl, received) => {
      assert.equal(blobUrl, 'blob:photo')
      labels = received
      return received.map((label, index) => ({ label, score: index === 1 ? 0.9 : 0.03 }))
    })
    assert.equal(events[0][0], 'create')
    assert.equal(events[1][0], 'revoke')
    assert.equal(events[1][1], 'blob:photo')
    assert.equal(labels.length, 4)
    assert.match(labels[0], /structural damage/i)
    assert.match(labels[1], /surface wear/i)
    assert.match(labels[2], /no obvious damage/i)
    assert.match(labels[3], /unclear/i)
    assert.match(message, /inspect/i)
    assert.doesNotMatch(message, /safe|condition/i)
  })
})

test('inspect revokes the object URL when classification throws', async () => {
  await withMockObjectUrl('blob:fail', async (events) => {
    await assert.rejects(
      inspect(image, 'sofa', async () => {
        throw new Error('classifier failed')
      }),
      /classifier failed/,
    )
    assert.equal(events.length, 2)
    assert.equal(events[1][0], 'revoke')
    assert.equal(events[1][1], 'blob:fail')
  })
})

test('inspect falls back to an unclear-photo message', async () => {
  await withMockObjectUrl('blob:empty', async () => {
    const message = await inspect(image, 'desk', async () => [])
    assert.match(message, /not clear/i)
    assert.match(message, /inspect/i)
  })
})

const piece = {
  id: 'self',
  kind: 'chair',
  city: 'Austin',
  currency: 'USD',
  size: 100,
}

function comparable(id, priceCents, overrides = {}) {
  return {
    id,
    kind: 'chair',
    city: 'Austin',
    currency: 'USD',
    size: 100,
    priceCents,
    available: true,
    real: true,
    ...overrides,
  }
}

test('estimate filters comparables and excludes self and outliers', () => {
  const entries = [
    comparable('self', 999999),
    comparable('a', 10000),
    comparable('b', 11000, { size: 110 }),
    comparable('c', 12000, { size: 90 }),
    comparable('d', 13000, { size: 105 }),
    comparable('outlier', 900000),
    comparable('wrong-city', 50000, { city: 'Dallas' }),
    comparable('wrong-kind', 50000, { kind: 'sofa' }),
    comparable('wrong-currency', 50000, { currency: 'CAD' }),
    comparable('wrong-size', 50000, { size: 300 }),
    comparable('unavailable', 50000, { available: false }),
    comparable('fake', 50000, { real: false }),
    comparable('unpriced', null),
    comparable('float', 500.5),
  ]
  assert.deepEqual(estimate(piece, entries), {
    low: 10000,
    median: 11500,
    high: 13000,
    count: 4,
  })
})

test('estimate requires three usable comparables after outlier removal', () => {
  assert.equal(estimate(piece, [comparable('a', 10000), comparable('b', 11000)]), null)
  assert.equal(
    estimate(piece, [comparable('a', 10000), comparable('b', 11000), comparable('c', 900000)]),
    null,
  )
})

test('estimate returns integer cents and an integer median', () => {
  const result = estimate(piece, [
    comparable('a', 1000),
    comparable('b', 1001),
    comparable('c', 1002),
    comparable('d', 1003),
  ])
  assert.deepEqual(result, { low: 1000, median: 1002, high: 1003, count: 4 })
  assert.ok(Number.isInteger(result.median))
})
