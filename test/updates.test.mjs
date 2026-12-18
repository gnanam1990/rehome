import test from 'node:test'
import assert from 'node:assert/strict'
import { updates } from '../public/community/updates.js'
const board = (extra = {}) => ({
  user: { id: 'u1' },
  jobs: [],
  needs: [],
  stars: [],
  invitations: [],
  ...extra,
})
test('updates reports supported changes and ignores noise', () => {
  const previous = board({
    jobs: [{ id: 'j1', title: 'Kitchen', phase: 'review', messages: [{ id: 'm1', mine: false }] }],
    needs: [{ id: 'n1', matches: [{ id: 'a1', title: 'Oak table' }] }],
    stars: [{ piece: 'p1', title: 'Lamp', status: 'reserved' }],
    invitations: [{ id: 'i1', title: 'Old invite' }],
  })
  const next = board({
    jobs: [
      {
        id: 'j1',
        title: 'Kitchen',
        phase: 'ready',
        address: '1 Secret St',
        messages: [
          { id: 'm1', mine: false },
          { id: 'm2', mine: false, body: 'Secret body' },
          { id: 'm2', mine: false },
          { id: 'm4', mine: false },
          { id: 'm3', mine: true },
        ],
      },
      { id: 'j2', title: 'Sofa', phase: 'new', messages: [] },
    ],
    needs: [
      {
        id: 'n1',
        matches: [
          { id: 'a1', title: 'Oak table' },
          { id: 'a2', title: 'Pine chair' },
        ],
      },
    ],
    stars: [
      { piece: 'p1', title: 'Lamp', status: 'available' },
      { piece: 'p2', title: 'Rug', status: 'available' },
    ],
    invitations: [
      { id: 'i1', title: 'Old invite' },
      { id: 'i2', title: 'New invite' },
      { id: 'i2', title: 'New invite' },
    ],
  })
  const result = updates(previous, next)
  assert.deepEqual(result, [
    'Phase changed: Kitchen is now ready',
    '2 new messages from other members about Kitchen',
    'New job: Sofa',
    'New saved match: Pine chair',
    'Favourite available again: Lamp',
    'New invitation: New invite',
  ])
  assert.ok(result.every((line) => !line.includes('Secret') && !/[<>]/.test(line)))
  assert.deepEqual(updates(undefined, previous), [])
  assert.deepEqual(updates({ ...previous, user: { id: 'u2' } }, previous), [])
  assert.deepEqual(updates(previous, previous), [])
  const duplicate = board({
    jobs: [
      {
        id: 'j1',
        title: 'Kitchen',
        phase: 'review',
        messages: [
          { id: 'm1', mine: false },
          { id: 'm2', mine: false },
        ],
      },
    ],
    needs: [
      {
        id: 'n1',
        matches: [
          { id: 'a1', title: 'Oak table' },
          { id: 'a2', title: 'Pine chair' },
          { id: 'a2', title: 'Pine chair' },
        ],
      },
    ],
    stars: [{ piece: 'p1', title: 'Lamp', status: 'reserved' }],
    invitations: [
      { id: 'i1', title: 'Old invite' },
      { id: 'i2', title: 'New invite' },
      { id: 'i2', title: 'New invite' },
    ],
  })
  assert.deepEqual(updates(previous, duplicate), [
    '1 new message from another member about Kitchen',
    'New saved match: Pine chair',
    'New invitation: New invite',
  ])
})
