export function updates(previous, next) {
  if (!previous?.user || !next?.user || previous.user.id !== next.user.id) return []
  const out = []
  const seen = new Set()
  const add = (text) => {
    if (!seen.has(text)) {
      seen.add(text)
      out.push(text)
    }
  }
  const clean = (value) =>
    String(value ?? '')
      .replace(/<[^>]*>/g, '')
      .trim()
  const label = (item, fallback) => clean(item?.title) || fallback

  const oldJobs = new Map((previous.jobs || []).map((job) => [job.id, job]))
  for (const job of next.jobs || []) {
    const old = oldJobs.get(job.id)
    if (!old) add(`New job: ${label(job, 'Untitled job')}`)
    else if (old.phase !== job.phase)
      add(`Phase changed: ${label(job, 'Untitled job')} is now ${clean(job.phase)}`)
    const oldIds = new Set((old?.messages || []).map((message) => message.id))
    const fresh = new Set(
      (job.messages || [])
        .filter((message) => !message.mine && !oldIds.has(message.id))
        .map((message) => message.id),
    )
    if (fresh.size) {
      const noun = fresh.size === 1 ? 'message' : 'messages'
      const who = fresh.size === 1 ? 'another member' : 'other members'
      add(`${fresh.size} new ${noun} from ${who} about ${label(job, 'an untitled job')}`)
    }
  }

  const oldNeeds = new Map((previous.needs || []).map((need) => [need.id, need]))
  for (const need of next.needs || []) {
    const oldIds = new Set((oldNeeds.get(need.id)?.matches || []).map((match) => match.id))
    for (const match of need.matches || []) {
      if (!oldIds.has(match.id)) add(`New saved match: ${label(match, 'Untitled match')}`)
    }
  }

  const oldStars = new Map((previous.stars || []).map((star) => [star.piece, star]))
  for (const star of next.stars || []) {
    const old = oldStars.get(star.piece)
    if (old && old.status !== 'available' && star.status === 'available') {
      add(`Favourite available again: ${label(star, 'Untitled piece')}`)
    }
  }

  const oldInvites = new Set((previous.invitations || []).map((invite) => invite.id))
  for (const invite of next.invitations || []) {
    if (!oldInvites.has(invite.id)) add(`New invitation: ${label(invite, 'Untitled invitation')}`)
  }

  return out
}
