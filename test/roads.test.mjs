import test from 'node:test'
import assert from 'node:assert/strict'
import { km, orderStops } from '../public/community/roads.js'
const start = { lat: 0.02, lon: 0 }
const stops = [
  { id: 'A', lat: 0.01, lon: 0 },
  { id: 'B', lat: 0, lon: 0 },
  { id: 'C', lat: 0, lon: 0.01 },
  { id: 'D', lat: 0, lon: -0.011 },
]
const cost = (path) => path.reduce((sum, p, i) => sum + km(i ? path[i - 1] : start, p), 0)
test('2-opt improves nearest-neighbor order', () => {
  const result = orderStops(start, stops)
  assert.deepEqual(
    result.map((s) => s.id),
    ['A', 'C', 'B', 'D'],
  )
  assert.ok(cost(result) < cost(stops))
})
test('does not mutate inputs', () => {
  const before = structuredClone({ start, stops })
  const result = orderStops(start, stops)
  assert.notEqual(result, stops)
  assert.deepEqual({ start, stops }, before)
  result.pop()
  assert.equal(stops.length, 4)
})
