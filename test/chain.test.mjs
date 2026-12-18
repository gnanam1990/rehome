import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planChain } from '../src/chain.mjs'

test('relays a piece through a middle home', () => {
  const rows = [
    { id: 'donor', need: null, item: { id: 'p1', width: 10, depth: 8 } },
    { id: 'middle', need: { width: 10, depth: 8 }, item: { id: 'p2', width: 7, depth: 6 } },
    { id: 'requester', need: { width: 7, depth: 6 }, item: null },
  ]

  assert.deepEqual(planChain(rows), [
    { from: 'donor', to: 'middle', piece: 'p1' },
    { from: 'middle', to: 'requester', piece: 'p2' },
  ])
})

test('moves directly when the donated piece fits', () => {
  const rows = [
    { id: 'donor', need: null, item: { id: 'p1', width: 6, depth: 5 } },
    { id: 'requester', need: { width: 7, depth: 6 }, item: null },
  ]

  assert.deepEqual(planChain(rows), [{ from: 'donor', to: 'requester', piece: 'p1' }])
})

test('returns no transfers when nothing fits', () => {
  const rows = [
    { id: 'donor', need: null, item: { id: 'p1', width: 20, depth: 20 } },
    { id: 'requester', need: { width: 10, depth: 10 }, item: null },
  ]

  assert.deepEqual(planChain(rows), [])
})

test('rejects duplicate item ids', () => {
  const rows = [
    { id: 'donor', need: null, item: { id: 'same', width: 10, depth: 10 } },
    { id: 'middle', need: { width: 10, depth: 10 }, item: { id: 'same', width: 8, depth: 8 } },
    { id: 'requester', need: { width: 8, depth: 8 }, item: null },
  ]

  assert.throws(() => planChain(rows))
})
