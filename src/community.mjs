import { extras, social, handoffTools, cleanJob } from './handoff-tools.mjs'
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { rankOffers } from './real-match.mjs'

const digest = (x) => createHash('sha256').update(x).digest('hex')
const secret = () => randomBytes(32).toString('hex')
const derive = promisify(scrypt)
const kinds = ['chair', 'desk', 'table', 'sofa', 'bed', 'shelf', 'lamp', 'cabinet', 'other']
const currencies = [
  'USD',
  'INR',
  'GBP',
  'EUR',
  'CAD',
  'AUD',
  'SGD',
  'JPY',
  'NZD',
  'CHF',
  'ZAR',
  'AED',
  'BRL',
  'MXN',
]
export function requireThat(ok, message = 'Check the form.', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
export function text(s, min = 1, max = 80) {
  requireThat(
    typeof s === 'string' &&
      !/[\u0000-\u001f\u007f]/.test(s) &&
      s.trim().length >= min &&
      s.trim().length <= max,
    'Check the length and format of your entry.',
  )
  return s.trim()
}
export function number(v, min = 0, max = 500) {
  requireThat(Number.isInteger(v) && v >= min && v <= max, 'Check the measurements and amount.')
  return v
}
function specs(b) {
  requireThat(
    kinds.includes(b.kind) && currencies.includes(b.currency),
    'Choose a category and currency.',
  )
  return [
    b.kind,
    text(b.city, 2, 64),
    number(b.width, 1),
    number(b.depth, 1),
    number(b.amount, 0, 100000000),
    b.currency,
  ]
}
export async function photo(data) {
  requireThat(
    typeof data === 'string' &&
      data.length < 3000000 &&
      /^data:image\/(png|jpeg|webp);base64,/.test(data),
    'Use a JPEG, PNG or WebP photo under 2 MB.',
  )
  try {
    const image = sharp(Buffer.from(data.split(',')[1], 'base64'), {
      limitInputPixels: 18000000,
      failOn: 'error',
    })
    const info = await image.metadata()
    if (
      !['jpeg', 'png', 'webp'].includes(info.format) ||
      info.pages > 1 ||
      Math.min(info.width, info.height) < 96
    )
      throw Error()
    return await image
      .rotate()
      .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer()
  } catch {
    requireThat(false, 'Choose a clear photo between 96 pixels and 18 megapixels.')
  }
}

export async function account(db, action, b) {
  const handle = text(b.handle, 3, 30).toLowerCase()
  requireThat(
    /^[a-z0-9][a-z0-9_.-]{2,29}$/.test(handle),
    'Use 3–30 letters, numbers, dots, underscores or hyphens.',
  )
  requireThat(
    typeof b.password === 'string' && b.password.length >= 12 && b.password.length <= 128,
    'Use a password with 12–128 characters.',
  )
  const current = await db.one('SELECT * FROM members WHERE handle=$1', [handle])
  const salt = action === 'login' && current ? current.secret.split(':')[0] : secret()
  const hash = await derive(b.password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })
  const encoded = salt + ':' + hash.toString('hex')
  const token = secret(),
    key = secret()
  const id = await db.tx(async (t) => {
    let id = current?.id
    if (action === 'register') {
      id = randomUUID()
      const row = await t.one(
        'INSERT INTO members(id,handle,secret,recovery,city) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id',
        [id, handle, encoded, digest(key), text(b.city, 2, 64)],
      )
      requireThat(row, 'Choose a different username.', 409)
    } else if (action === 'recover') {
      const row = await t.one(
        'UPDATE members SET secret=$1,recovery=$2 WHERE handle=$3 AND recovery=$4 RETURNING id',
        [encoded, digest(key), handle, digest(text(b.code, 64, 64))],
      )
      requireThat(row, 'Check the username and recovery key.', 401)
      id = row.id
      await t.rows('DELETE FROM sessions WHERE member=$1', [id])
    } else {
      const row = await t.one('SELECT secret FROM members WHERE id=$1 FOR UPDATE', [id || null])
      requireThat(
        row && timingSafeEqual(Buffer.from(encoded), Buffer.from(row.secret)),
        'Check your username and password.',
        401,
      )
    }
    await t.rows('DELETE FROM sessions WHERE expires<=now()')
    await t.rows('INSERT INTO sessions(digest,member) VALUES($1,$2)', [digest(token), id])
    return id
  })
  return { token, data: { id, handle, recovery: action === 'login' ? undefined : key } }
}
export async function member(db, token) {
  if (!token) return null
  return (
    (await db.one(
      'SELECT m.id,m.handle,m.city,m.prefs FROM sessions s JOIN members m ON m.id=s.member WHERE s.digest=$1 AND s.expires>now()',
      [digest(token)],
    )) || null
  )
}
export const signout = (db, token) => db.rows('DELETE FROM sessions WHERE digest=$1', [digest(token)])
const fields =
  'p.id,p.owner,p.title,p.kind,p.city,p.width,p.depth,p.height,p.price,p.currency,p.condition,p.notes,p.status,p.created,p.kg,p.area,p.access_note,p.revision,(SELECT count(*)::int FROM galleries WHERE piece=p.id) AS photos'
export async function board(db, user, city = '', page = 0) {
  const id = user?.id || null
  const list = await db.rows(
    `SELECT ${fields} FROM pieces p WHERE status='available' AND ($1='' OR lower(city)=lower($1))
 ORDER BY p.created DESC,p.id LIMIT 61 OFFSET $2`,
    [text(city, 0, 64), number(page, 0, 10000) * 60],
  )
  const entries = list.slice(0, 60).map(({ owner, ...p }) => ({ ...p, mine: owner === id }))
  const response = { user, entries, more: list.length > 60 }
  if (!user) return response
  const needs = await db.rows('SELECT * FROM needs WHERE owner=$1 ORDER BY created DESC', [id])
  for (const n of needs) {
    const offers = await db.rows(
      `SELECT ${fields} FROM pieces p WHERE status='available' AND owner<>$1 AND lower(city)=lower($2) AND (price=0 OR currency=$3) AND kind=$4 AND width<=$5 AND depth<=$6 AND price<=$7 ORDER BY price, width*depth DESC, id LIMIT 24`,
      [id, n.city, n.currency, n.kind, n.width, n.depth, n.budget],
    )
    n.matches = rankOffers(offers, n).map(({ owner, ...p }) => p)
  }
  const mine = await db.rows(
    `SELECT ${fields} FROM pieces p WHERE owner=$1 AND status<>'retired' ORDER BY created DESC LIMIT 100`,
    [id],
  )
  const jobs = await db.rows(
    `SELECT h.id,h.piece,h.phase,h.group_id,h.slot,p.kind,p.kg,p.access_note,
 (SELECT phase FROM handoffs WHERE id=h.previous_job) AS prior,
 CASE WHEN h.phase='moving' AND (h.position->>'time')::bigint > extract(epoch FROM now())*1000-120000 THEN h.position END AS position,
 (SELECT rating FROM reviews WHERE job=h.id AND author=$1) AS rating,
 (SELECT handle FROM members WHERE id=coalesce(h.driver,h.candidate)) AS driver_name,
 (SELECT coalesce(json_agg(m ORDER BY m.id),'[]') FROM
 (SELECT ch.id,ch.body,ch.posted,ch.author=$1 AS mine,CASE WHEN ch.author=h.recipient THEN 'Recipient' WHEN ch.author=p.owner THEN 'Donor' ELSE 'Driver' END AS role
 FROM chats ch WHERE ch.job=h.id ORDER BY ch.id DESC LIMIT 40) m) AS messages,h.note,h.updated,p.title,p.currency,p.price,p.width,p.depth,p.height,p.city,
 CASE WHEN p.owner=$1 THEN 'donor' WHEN h.recipient=$1 THEN 'recipient' ELSE 'volunteer' END AS role,
 CASE WHEN h.driver=$1 OR p.owner=$1 THEN h.pickup END AS pickup,
 CASE WHEN h.driver=$1 OR h.recipient=$1 THEN h.destination END AS destination,
 (SELECT json_agg(json_build_object('action',action,'time',happened) ORDER BY id) FROM activity WHERE job=h.id) AS history
 FROM handoffs h JOIN pieces p ON h.piece=p.id WHERE $1 IN (p.owner,h.recipient,h.driver)
 ORDER BY h.phase IN ('complete','cancelled','damaged'),h.updated DESC LIMIT 100`,
    [id],
  )
  const invitations = await db.rows(
    "SELECT h.id,h.slot,p.title,p.city,p.width,p.height,p.depth,p.kg FROM handoffs h JOIN pieces p ON p.id=h.piece WHERE h.candidate=$1 AND phase='ready'",
    [id],
  )
  return { ...response, needs, mine, jobs, invitations, ...(await extras(db, user, jobs)) }
}
export async function getPhoto(db, id, user, seq = 0) {
  if (!Number.isInteger(seq) || seq < 0 || seq > 3) return null
  return (
    await db.one(
      `SELECT CASE WHEN $3::int=0 THEN p.photo ELSE (SELECT photo FROM galleries WHERE piece=p.id AND seq=$3) END AS photo FROM pieces p WHERE id=$1 AND (status='available' OR owner=$2 OR EXISTS(
 SELECT 1 FROM handoffs h WHERE h.piece=p.id AND $2 IN (h.driver,h.recipient) AND h.phase NOT IN ('cancelled','damaged')))`,
      [id, user?.id || null, seq],
    )
  )?.photo
}
export const uuid = (s) => {
  requireThat(
    typeof s === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s),
    'Invalid reference.',
  )
  return s
}

export async function change(db, user, b) {
  const me = user.id,
    act = b.action,
    id = randomUUID()
  const image = act === 'publish' || (act === 'edit' && b.photo) ? await photo(b.photo) : null
  const gallery = []
  if (['publish', 'edit'].includes(act) && b.gallery) {
    requireThat(Array.isArray(b.gallery) && b.gallery.length <= 3)
    for (const extra of b.gallery) gallery.push(await photo(extra))
  }
  return db.tx(async (t) => {
    await t.one('SELECT id FROM members WHERE id=$1 FOR UPDATE', [me])
    const tool = await social(t, user, b)
    if (tool) return tool
    async function metadata(piece) {
      const area = b.area
      if (area)
        requireThat(
          Number.isFinite(area.lat) &&
            Math.abs(area.lat) <= 90 &&
            Number.isFinite(area.lon) &&
            Math.abs(area.lon) <= 180,
        )
      await t.rows('UPDATE pieces SET kg=$2,access_note=$3,area=$4,revision=revision+1 WHERE id=$1', [
        piece,
        b.kg ? number(+b.kg, 1, 3000) : null,
        text(b.access_note || '', 0, 140),
        area ? JSON.stringify({ lat: +area.lat.toFixed(2), lon: +area.lon.toFixed(2) }) : null,
      ])
      if (gallery.length || b.removeExtras) {
        await t.rows('DELETE FROM galleries WHERE piece=$1', [piece])
        for (let i = 0; i < gallery.length; i++)
          await t.rows('INSERT INTO galleries VALUES($1,$2,$3)', [piece, i + 1, gallery[i]])
      }
    }
    if (act === 'publish' || act === 'edit') {
      const data = [
        me,
        ...specs(b),
        text(b.title, 3, 72),
        number(b.height, 1),
        text(b.condition, 2, 48),
        text(b.notes || '', 0, 450),
        image,
      ]
      if (act === 'publish') {
        const count = await t.one(
          "SELECT count(*) AS n FROM pieces WHERE owner=$1 AND status IN ('available','held')",
          [me],
        )
        requireThat(+count.n < 40, 'You already have 40 active listings.', 409)
        await t.rows(
          'INSERT INTO pieces(owner,kind,city,width,depth,price,currency,title,height,condition,notes,photo,id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
          [...data, id],
        )
        await metadata(id)
        return { id }
      }
      const edited = await t.one(
        "UPDATE pieces SET kind=$2,city=$3,width=$4,depth=$5,price=$6,currency=$7,title=$8,height=$9,condition=$10,notes=$11,photo=coalesce($12,photo) WHERE owner=$1 AND id=$13 AND status='available' RETURNING id",
        [...data, uuid(b.id)],
      )
      requireThat(edited, 'Only your available pieces can be edited.', 409)
      await metadata(edited.id)
      return edited
    }
    if (act === 'retire') {
      const piece = await t.one(
        "UPDATE pieces SET status='retired',photo=''::bytea WHERE id=$1 AND owner=$2 AND status='available' RETURNING id",
        [uuid(b.id), me],
      )
      requireThat(piece, 'Listing no longer available.', 409)
      await t.rows('DELETE FROM galleries WHERE piece=$1', [piece.id])
      return piece
    }
    if (act === 'report') {
      await t.rows(
        'INSERT INTO reports(piece,reporter,reason) SELECT id,$2,$3 FROM pieces WHERE id=$1 ON CONFLICT DO NOTHING',
        [uuid(b.id), me, text(b.reason, 4, 300)],
      )
      return { ok: true }
    }
    if (act === 'need') {
      requireThat(
        +(await t.one('SELECT count(*) AS n FROM needs WHERE owner=$1', [me])).n < 12,
        'Remove an old search before adding another.',
        409,
      )
      await t.rows(
        'INSERT INTO needs(id,owner,kind,city,width,depth,budget,currency) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        [id, me, ...specs(b)],
      )
      return { id }
    }
    if (act === 'forget') {
      await t.rows('DELETE FROM needs WHERE id=$1 AND owner=$2', [uuid(b.id), me])
      return { ok: true }
    }
    if (act === 'request') {
      const piece = await t.one(
        "UPDATE pieces SET status='held' WHERE id=$1 AND owner<>$2 AND status='available' AND price=$3 AND currency=$4 RETURNING id",
        [uuid(b.id), me, number(b.price, 0, 100000000), text(b.currency, 3, 3)],
      )
      requireThat(piece, 'The piece is yours, changed, or already reserved. Refresh the market.', 409)
      await t.rows("INSERT INTO handoffs(id,piece,recipient,phase) VALUES($1,$2,$3,'requested')", [
        id,
        piece.id,
        me,
      ])
      await t.rows("INSERT INTO activity(job,actor,action) VALUES($1,$2,'request')", [id, me])
      return { id }
    }
    return transition(t, me, b)
  })
}

async function transition(t, me, b) {
  const claim = b.action === 'claim'
  const condition = claim ? 'h.invite=$1 AND h.expires>now()' : 'h.id=$1'
  const job = await t.one(
    'SELECT h.*,p.owner FROM handoffs h JOIN pieces p ON h.piece=p.id WHERE ' +
      condition +
      ' FOR UPDATE OF h',
    [claim ? digest(text(b.code, 64, 64)) : uuid(b.id)],
  )
  requireThat(job, 'No active handoff or invitation found.', 404)
  const donor = job.owner === me,
    recipient = job.recipient === me,
    driver = job.driver === me
  const phase = job.phase
  const valid = (...states) => states.includes(phase)
  const guard = (ok) =>
    requireThat(ok, 'This action is unavailable for your role or the current handoff.', 409)
  const special = await handoffTools(t, me, job, b)
  if (special) return special
  let code
  switch (b.action) {
    case 'offer':
      guard(donor && valid('requested', 'missed'))
      if (job.previous_job)
        requireThat(
          (await t.one('SELECT phase FROM handoffs WHERE id=$1', [job.previous_job])).phase ===
            'complete',
          'Wait until the previous household confirms receipt.',
        )
      job.pickup = text(b.address, 6, 230)
      job.slot = new Date(text(b.slot, 16, 40))
      requireThat(
        +job.slot > Date.now() && +job.slot < Date.now() + 60 * 86400000,
        'Choose a pickup in the next 60 days.',
      )
      job.phase = 'offered'
      job.driver = null
      job.destination = null
      job.note = null
      break
    case 'accept':
      guard(recipient && valid('offered') && +new Date(job.slot) > Date.now())
      job.destination = text(b.address, 6, 230)
      job.phase = 'ready'
      break
    case 'invite':
      guard((recipient || donor) && valid('ready'))
      code = secret()
      job.invite = digest(code)
      job.expires = new Date(Date.now() + 86400000)
      break
    case 'claim':
      guard(!donor && !recipient && !driver && valid('ready'))
      job.driver = me
      job.phase = 'assigned'
      job.invite = null
      job.expires = null
      break
    case 'pickup':
      guard(driver && valid('assigned'))
      job.phase = 'moving'
      break
    case 'arrive':
      guard(driver && valid('moving'))
      job.phase = 'arrived'
      break
    case 'confirm':
      guard(recipient && valid('arrived'))
      job.phase = 'complete'
      break
    case 'miss':
      guard(
        (driver && valid('assigned')) || ((donor || recipient) && valid('assigned', 'ready', 'offered')),
      )
      job.phase = 'missed'
      job.driver = null
      job.note = text(b.note, 2, 150)
      break
    case 'retry':
      guard(driver && valid('moving'))
      job.note = text(b.note, 2, 150)
      break
    case 'damage':
      guard(donor && valid('requested', 'offered', 'ready', 'assigned', 'missed'))
      job.phase = 'damaged'
      break
    case 'cancel':
      guard((donor || recipient) && valid('requested', 'offered', 'ready', 'assigned', 'missed'))
      job.phase = 'cancelled'
      break
    default:
      requireThat(false, 'Unknown change.')
  }
  if (['damaged', 'cancelled', 'complete', 'missed'].includes(job.phase)) {
    job.invite = job.pickup = job.destination = job.expires = null
    if (job.phase !== 'missed') {
      const state = { cancelled: 'available', damaged: 'retired', complete: 'delivered' }[job.phase]
      await t.rows(
        "UPDATE pieces SET status=$1,photo=CASE WHEN $1='retired' THEN ''::bytea ELSE photo END WHERE id=$2",
        [state, job.piece],
      )
    }
  }
  await t.rows(
    'UPDATE handoffs SET phase=$1,driver=$2,invite=$3,expires=$4,pickup=$5,destination=$6,slot=$7,note=$8,updated=now() WHERE id=$9',
    [
      job.phase,
      job.driver,
      job.invite,
      job.expires,
      job.pickup,
      job.destination,
      job.slot,
      job.note,
      job.id,
    ],
  )
  if (!['retry'].includes(b.action)) await cleanJob(t, job)
  await t.rows('INSERT INTO activity(job,actor,action) VALUES($1,$2,$3)', [job.id, me, b.action])
  return { id: job.id, phase: job.phase, code }
}

// Release only unattended reservations. Furniture in transit must stay reserved.
export function expireHolds(db) {
  return db.tx(async (t) => {
    await t.rows(
      "UPDATE handoffs SET position=NULL WHERE position IS NOT NULL AND (position->>'time')::bigint < extract(epoch FROM now())*1000-120000",
    )
    const stale = await t.rows(`SELECT id,piece,group_id FROM handoffs h
    WHERE (previous_job IS NULL OR EXISTS(SELECT 1 FROM handoffs prev WHERE prev.id=h.previous_job AND prev.phase='complete')) AND ((phase IN ('requested','missed') AND updated < now()-interval '24 hours')
       OR (phase IN ('offered','ready','assigned') AND slot < now()-interval '24 hours'))
    ORDER BY updated LIMIT 100 FOR UPDATE SKIP LOCKED`)
    for (const job of stale) {
      await t.rows(
        "UPDATE handoffs SET phase='cancelled',invite=NULL,expires=NULL,pickup=NULL,destination=NULL,updated=now() WHERE id=$1",
        [job.id],
      )
      await t.rows("UPDATE pieces SET status='available' WHERE id=$1 AND status='held'", [job.piece])
      await cleanJob(t, { ...job, phase: 'cancelled' })
      await t.rows("INSERT INTO activity(job,action) VALUES($1,'expired')", [job.id])
    }
    return stale.length
  })
}

export async function inventory(db, user, cursor) {
  const list = await db.rows(
    `SELECT ${fields} FROM pieces p WHERE status='available' AND ($1::uuid IS NULL OR p.id>$1) ORDER BY p.id LIMIT 201`,
    [cursor ? uuid(cursor) : null],
  )
  return {
    more: list.length > 200,
    entries: list.slice(0, 200).map(({ owner, ...p }) => ({ ...p, mine: owner === user?.id })),
  }
}
