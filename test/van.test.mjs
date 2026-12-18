import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planLoads } from '../src/van.mjs'

const van = { width: 10, depth: 5, height: 5, kg: 100 }
const item = (id, width, kg, slot) => ({ id, width, depth: 2, height: 2, kg, slot })

test('packs side-by-side and opens a trip when full', () => {
  const jobs = [
    item('c', 4, 30, '2026-01-01T00:20:00Z'),
    item('a', 6, 10, '2026-01-01T00:00:00Z'),
    item('b', 5, 20, '2026-01-01T00:10:00Z'),
  ]
  assert.deepEqual(planLoads(jobs, van).trips, [
    { ids: ['a'], kg: 10 },
    { ids: ['b', 'c'], kg: 50 },
  ])
})

test('starts new trips for weight and time limits', () => {
  const jobs = [
    item('c', 1, 10, '2026-01-01T01:31:00Z'),
    item('b', 1, 30, '2026-01-01T00:30:00Z'),
    item('a', 1, 80, '2026-01-01T00:00:00Z'),
  ]
  assert.deepEqual(planLoads(jobs, van).trips, [
    { ids: ['a'], kg: 80 },
    { ids: ['b'], kg: 30 },
    { ids: ['c'], kg: 10 },
  ])
})

test('rejects missing measurements and oversized jobs', () => {
  const jobs = [
    { id: 'bad', width: 1, depth: 1, kg: 1, slot: '2026-01-01T00:00:00Z' },
    item('big', 11, 1, '2026-01-01T00:00:00Z'),
    item('ok', 1, 1, '2026-01-01T00:00:00Z'),
  ]
  const result = planLoads(jobs, van)
  assert.deepEqual(
    result.rejected.map(({ id }) => id),
    ['bad', 'big'],
  )
  assert.equal(result.rejected[0].reason, 'missing height')
  assert.deepEqual(result.trips, [{ ids: ['ok'], kg: 1 }])
})
