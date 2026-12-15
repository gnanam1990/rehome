const householdRoles = new Set(['A', 'B', 'C'])

export function commandFor(role, state, msg) {
  if (role !== 'owner' && !householdRoles.has(role)) {
    throw new Error('Unknown role.')
  }

  if (
    msg === null ||
    typeof msg !== 'object' ||
    !Object.prototype.hasOwnProperty.call(msg, 'rev') ||
    !Number.isInteger(msg.rev)
  ) {
    throw new Error('Plan revision must be an integer.')
  }

  const action = msg.action
  const rev = msg.rev

  if (role === 'owner') {
    if (action === 'request') return {action, rev}
    if (action === 'deliver') return {action, rev}
    if (action === 'offer') {
      if (
        !Object.prototype.hasOwnProperty.call(msg, 'width') ||
        !Object.prototype.hasOwnProperty.call(msg, 'depth')
      ) {
        throw new Error('Offer dimensions are required.')
      }
      return {action, rev, width: msg.width, depth: msg.depth}
    }
    throw new Error('Action unavailable for this role.')
  }

  if (action !== 'yes' && action !== 'no' && action !== 'withdraw') {
    throw new Error('Action unavailable for this role.')
  }

  if (
    Object.prototype.hasOwnProperty.call(msg, 'home') &&
    msg.home !== role
  ) {
    throw new Error('This action belongs to another household.')
  }

  return {action, rev, home: role}
}

export function projectFor(role, state) {
  if (role === 'owner') return state

  const home = householdRoles.has(role)
    ? state.homes?.find(({id}) => id === role)
    : null

  if (!home) throw new Error('Unknown role.')

  const route = state.route ?? []
  const legIndex = route.findIndex(({to}) => to === role)
  const declined = state.locked?.includes(role) ?? false
  const active = !declined && legIndex >= 0 && state.phase !== 'draft'
  const delivered = legIndex >= 0 && state.stops > legIndex

  let status = 'inactive'
  if (declined) {
    status = 'declined'
  } else if (active) {
    if (delivered) {
      status = 'delivered'
    } else if (state.approved?.includes(role)) {
      status = 'accepted'
    } else {
      status = 'waiting'
    }
  }

  const items = state.items ?? []
  const deskFor = deskId =>
    deskId == null ? null : items.find(({id}) => id === deskId) ?? null
  const outgoingLeg = active
    ? route.find(({from}) => from === role) ?? null
    : null

  return {
    name: home.name,
    phase: state.phase,
    rev: state.rev,
    incoming: active ? deskFor(route[legIndex].item) : null,
    outgoing: outgoingLeg ? deskFor(outgoingLeg.item) : null,
    status
  }
}
