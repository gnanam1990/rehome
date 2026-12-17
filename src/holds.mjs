const ACTIVE = new Set(['pending', 'accepted'])
const ACCEPTED = new Set(['accepted'])
const DISPATCHED = new Set(['out', 'missed', 'done'])

const itemIds = (s, statuses) => new Set(
  (s.offers ?? [])
    .filter(offer => statuses.has(offer.status))
    .flatMap(offer => (offer.items ?? []).map(item => item.id)),
)

const acceptedIds = s => itemIds(s, ACCEPTED)

export function heldIds(s) {
  if (s.cancelled) {
    if (Array.isArray(s.deliveredIds)) return new Set(s.deliveredIds)
    return DISPATCHED.has(s.phase) ? acceptedIds(s) : new Set()
  }

  if (s.phase === 'draft') return new Set()
  if (DISPATCHED.has(s.phase)) return acceptedIds(s)
  return itemIds(s, ACTIVE)
}
