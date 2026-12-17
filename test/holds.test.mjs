import test from 'node:test'
import assert from 'node:assert/strict'

import { heldIds } from '../src/holds.mjs'

const item = id => ({ id })
const offer = (id, status, ...ids) => ({ id, status, items: ids.map(item) })
const state = (phase, offers = [], extra = {}) => ({
  phase,
  offers,
  cancelled: false,
  ...extra,
})

test('draft holds nothing', () => {
  const s = state('draft', [
    offer('home-a', 'pending', 'a1'),
    offer('home-b', 'accepted', 'b1'),
  ])

  const held = heldIds(s)
  assert.ok(held instanceof Set)
  assert.deepEqual(held, new Set())
})

test('review holds pending and accepted pieces only', () => {
  const s = state('review', [
    offer('home-a', 'pending', 'a1', 'a2'),
    offer('home-b', 'accepted', 'b1'),
    offer('home-c', 'declined', 'c1'),
    offer('home-d', 'withdrawn', 'd1'),
    offer('home-e', 'released', 'e1'),
  ])

  assert.deepEqual(heldIds(s), new Set(['a1', 'a2', 'b1']))
})

test('dispatch holds accepted pieces', () => {
  const s = state('out', [
    offer('home-a', 'accepted', 'a1', 'a2'),
    offer('home-b', 'pending', 'b1'),
  ])

  assert.deepEqual(heldIds(s), new Set(['a1', 'a2']))
})

test('retry keeps every accepted piece', () => {
  const s = state('missed', [
    offer('home-a', 'accepted', 'a1', 'a2'),
    offer('home-b', 'accepted', 'b1'),
  ])

  assert.deepEqual(heldIds(s), new Set(['a1', 'a2', 'b1']))
})

test('completion keeps every accepted piece', () => {
  const s = state('done', [
    offer('home-a', 'accepted', 'a1'),
    offer('home-b', 'accepted', 'b1'),
  ])

  assert.deepEqual(heldIds(s), new Set(['a1', 'b1']))
})

test('cancellation keeps only deliveredIds', () => {
  const s = state('out', [offer('home-a', 'accepted', 'a1', 'a2')], {
    cancelled: true,
    deliveredIds: ['a1'],
  })

  assert.deepEqual(heldIds(s), new Set(['a1']))
})

test('cancellation with empty deliveredIds holds nothing', () => {
  const s = state('out', [offer('home-a', 'accepted', 'a1')], {
    cancelled: true,
    deliveredIds: [],
  })

  assert.deepEqual(heldIds(s), new Set())
})

test('pre-dispatch cancellation defaults to no held ids', () => {
  const s = state('review', [
    offer('home-a', 'pending', 'a1'),
    offer('home-b', 'accepted', 'b1'),
    offer('home-c', 'released', 'c1'),
  ], { cancelled: true })

  assert.deepEqual(heldIds(s), new Set())
})

test('old cancelled route without deliveredIds keeps accepted pieces', () => {
  const s = state('out', [
    offer('home-a', 'accepted', 'a1', 'a2'),
    offer('home-b', 'released', 'b1'),
  ], { cancelled: true })

  assert.deepEqual(heldIds(s), new Set(['a1', 'a2']))
})
