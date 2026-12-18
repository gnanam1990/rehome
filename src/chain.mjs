import { solve } from './solver.mjs'

const isSize = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Number.isSafeInteger(value.width) &&
  value.width > 0 &&
  value.width <= 10000 &&
  Number.isSafeInteger(value.depth) &&
  value.depth > 0 &&
  value.depth <= 10000

const isPiece = (value) => isSize(value) && typeof value.id === 'string' && value.id.trim().length > 0

export function planChain(rows) {
  if (!Array.isArray(rows) || rows.length < 2 || rows.length > 7) {
    throw new Error('Invalid rows')
  }

  const participantIds = new Set()
  const pieceIds = new Set()
  const homes = []
  const items = []
  let donor = null
  let requester = null

  for (const row of rows) {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error('Invalid row')
    }

    const { id, need, item } = row
    if (typeof id !== 'string' || !id.trim() || participantIds.has(id)) {
      throw new Error('Invalid participant')
    }
    participantIds.add(id)

    if (need === null) {
      if (donor || !isPiece(item)) throw new Error('Invalid donor')
      donor = row
    } else {
      if (!isSize(need)) throw new Error('Invalid need')
      if (item === null) {
        if (requester) throw new Error('Invalid requester')
        requester = row
        homes.push({ id, width: need.width, depth: need.depth, current: null })
        continue
      }
      if (!isPiece(item)) throw new Error('Invalid piece')
      homes.push({ id, width: need.width, depth: need.depth, current: item.id })
    }

    if (item !== null) {
      if (pieceIds.has(item.id)) throw new Error('Duplicate piece')
      pieceIds.add(item.id)
      items.push({ id: item.id, width: item.width, depth: item.depth })
    }
  }

  if (!donor || !requester) throw new Error('Missing donor or requester')

  const result = solve(homes, items)
  if (!result) return []

  const owner = new Map()
  for (let index = 0; index < homes.length; index += 1) {
    const pieceId = result.allocation[index]
    if (pieceId !== null) owner.set(pieceId, index)
  }

  const transfers = []
  const seenPieces = new Set()
  const seenHomes = new Set()
  let from = donor.id
  let piece = donor.item.id

  while (true) {
    if (seenPieces.has(piece)) return []
    seenPieces.add(piece)

    const recipientIndex = owner.get(piece)
    if (recipientIndex === undefined) return []

    const recipient = homes[recipientIndex]
    if (recipient.current === piece || seenHomes.has(recipient.id)) return []
    seenHomes.add(recipient.id)

    transfers.push({ from, to: recipient.id, piece })

    if (recipient.id === requester.id) return transfers
    if (recipient.current === null) return []

    from = recipient.id
    piece = recipient.current
  }
}
