import test from 'node:test'
import assert from 'node:assert/strict'
import { roomFit, selectPieces } from '../public/demo/match.js'

const piece = (overrides = {}) => ({
  id: 1,
  category: 'Chairs',
  title: 'Oak Dining Chair',
  city: 'Austin',
  price: 0,
  width: 50,
  depth: 40,
  height: 90,
  kg: 8,
  ...overrides,
})

test('roomFit handles fits, rotation, height, large and invalid', () => {
  const space = { width: 100, depth: 80, height: 90 }
  assert.equal(roomFit(piece({ width: 100, depth: 80, height: 90 }), space), 'fits')
  assert.equal(roomFit(piece({ width: 80, depth: 100, height: 90 }), space), 'rotate')
  assert.equal(roomFit(piece({ width: 120, depth: 120, height: 91 }), space), 'tall')
  assert.equal(roomFit(piece({ width: 120, depth: 100, height: 90 }), space), 'large')

  for (const bad of [
    piece({ width: 0 }),
    piece({ depth: -1 }),
    piece({ height: Infinity }),
    piece({ width: '50' }),
  ]) {
    assert.equal(roomFit(bad, space), 'invalid')
  }
  assert.equal(roomFit(piece(), { width: 100, depth: 80, height: NaN }), 'invalid')
  assert.equal(roomFit(piece(), null), 'invalid')
})

test('selectPieces applies all filters together', () => {
  const items = [
    piece({ id: 1, title: 'Oak Dining Seat', width: 50, depth: 40, height: 90 }),
    piece({ id: 2, title: 'Oak Dining Chair', price: 40 }),
    piece({ id: 3, title: 'Oak Dining Seat', city: 'Boston' }),
    piece({ id: 4, category: 'Tables', title: 'Oak Dining Chair' }),
    piece({ id: 5, title: 'Lounge Chair' }),
    piece({ id: 6, title: 'Oak Dining Seat', height: 120 }),
  ]
  const filters = {
    category: 'cHaIrS',
    city: 'AUSTIN',
    query: '  oak   air ',
    free: true,
    space: { width: 50, depth: 40, height: 90 },
  }

  assert.deepEqual(
    selectPieces(items, filters).map((x) => x.id),
    [1],
  )
  assert.deepEqual(
    selectPieces(items, { query: 'aus' }).map((x) => x.id),
    [1, 2, 4, 5, 6],
  )
})

test('selectPieces keeps direct and turned fits when space is given', () => {
  const space = { width: 60, depth: 90, height: 100 }
  const items = [
    piece({ id: 1, width: 60, depth: 90, height: 100 }),
    piece({ id: 2, width: 90, depth: 60, height: 100 }),
    piece({ id: 3, width: 95, depth: 95, height: 100 }),
    piece({ id: 4, width: 60, depth: 90, height: 101 }),
    piece({ id: 5, width: 0, depth: 90, height: 100 }),
  ]
  assert.deepEqual(
    selectPieces(items, { space }).map((x) => x.id),
    [1, 2],
  )
})

test('selectPieces returns an empty array when nothing matches', () => {
  const items = [piece(), piece({ id: 2, category: 'Tables', city: 'Boston' })]
  assert.deepEqual(selectPieces(items, { category: 'Chair' }), [])
  assert.deepEqual(selectPieces(items, { city: 'Aus' }), [])
  assert.deepEqual(selectPieces(items, { query: 'oak missing' }), [])
  assert.deepEqual(selectPieces(items, { space: { width: 0, depth: 0, height: 0 } }), [])
  assert.deepEqual(selectPieces([]), [])
})

test('selectPieces and roomFit do not mutate inputs', () => {
  const items = [piece({ id: 1 }), piece({ id: 2, title: 'Oak Side Table', width: 90, depth: 60 })]
  const filters = { query: 'oak', space: { width: 60, depth: 90, height: 90 } }
  const itemsBefore = items.map((x) => ({ ...x }))
  const filtersBefore = { ...filters, space: { ...filters.space } }

  items.forEach((x) => Object.freeze(x))
  Object.freeze(items)
  Object.freeze(filters.space)
  Object.freeze(filters)

  const result = selectPieces(items, filters)

  assert.deepEqual(
    result.map((x) => x.id),
    [1, 2],
  )
  assert.notStrictEqual(result, items)
  assert.equal(roomFit(items[0], filters.space), 'fits')
  assert.deepEqual(items, itemsBefore)
  assert.deepEqual(filters, filtersBefore)
})
