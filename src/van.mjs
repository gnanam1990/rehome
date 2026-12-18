const HOUR = 60 * 60 * 1000
const KEYS = ['width', 'depth', 'height', 'kg']

export function planLoads(jobs, van) {
  const rejected = [],
    ready = []
  for (const job of jobs) {
    const key = KEYS.find((k) => !(Number.isFinite(job[k]) && job[k] > 0))
    if (key) {
      rejected.push({ id: job.id, reason: `missing ${key}` })
      continue
    }
    if (job.width > van.width || job.depth > van.depth || job.height > van.height) {
      rejected.push({ id: job.id, reason: 'oversized' })
      continue
    }
    if (job.kg > van.kg) {
      rejected.push({ id: job.id, reason: 'overweight' })
      continue
    }
    const time = Date.parse(job.slot)
    if (!Number.isFinite(time)) {
      rejected.push({ id: job.id, reason: 'missing slot' })
      continue
    }
    ready.push({ ...job, time })
  }
  ready.sort((a, b) => a.time - b.time)
  const trips = []
  let trip
  for (const job of ready) {
    const full = trip && (trip.width + job.width > van.width || trip.kg + job.kg > van.kg)
    const late = trip && job.time - trip.first > HOUR
    if (!trip || full || late) {
      trip = { ids: [], kg: 0, width: 0, first: job.time }
      trips.push(trip)
    }
    trip.ids.push(job.id)
    trip.kg += job.kg
    trip.width += job.width
  }
  return { trips: trips.map(({ ids, kg }) => ({ ids, kg })), rejected }
}
