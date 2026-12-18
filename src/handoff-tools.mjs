import { circle, myCircles } from './circles.mjs'
import { makeCode, checkCode, canPickUp } from './presence.mjs'
import { requireThat, uuid, number, text } from './community.mjs'

export function admin(user) {
  return !!process.env.REHOME_ADMIN_ID && user?.id === process.env.REHOME_ADMIN_ID
}
const locked = ['complete', 'damaged', 'cancelled']
export async function extras(db, user, jobs) {
  const me = user.id
  const result = { groups: await myCircles(db, me) }
  result.stars = await db.rows(
    'SELECT s.piece,p.title,p.city,p.status,p.kind FROM stars s JOIN pieces p ON s.piece=p.id WHERE s.member=$1 LIMIT 100',
    [me],
  )
  result.volunteers = await db.rows(
    `SELECT m.handle,m.prefs->>'vehicle' AS vehicle,round(avg(r.rating),1) rating,count(r.rating) votes
 FROM members m LEFT JOIN reviews r ON m.id=r.driver WHERE lower(m.city)=lower($1) AND m.id<>$2 AND m.prefs->>'volunteer'='yes' GROUP BY m.id ORDER BY m.handle LIMIT 40`,
    [user.city, me],
  )
  result.impact = await db.one(
    "SELECT count(*) AS moved,coalesce(sum(p.kg),0) AS kg,count(p.kg) AS weighed FROM handoffs h JOIN pieces p ON p.id=h.piece WHERE h.phase='complete' AND $1 IN (h.recipient,h.driver,p.owner)",
    [me],
  )
  result.closing = !!(await db.one('SELECT member FROM closures WHERE member=$1', [me]))
  if (admin(user)) {
    result.reports = await db.rows(
      'SELECT r.piece,r.reason,p.title,p.status FROM reports r JOIN pieces p ON p.id=r.piece WHERE NOT reviewed ORDER BY r.created LIMIT 60',
    )
    result.closures = await db.rows(
      'SELECT handle,requested FROM closures c JOIN members m ON m.id=c.member',
    )
  }
  return result
}
export async function social(t, user, b) {
  const me = user.id
  switch (b.action) {
    case 'circle':
    case 'joinCircle':
    case 'leaveCircle':
    case 'propose':
    case 'approveCircle':
      return circle(t, me, b)
    case 'profile': {
      const prefs = {
        name: text(b.name || '', 0, 48),
        vehicle: text(b.vehicle || '', 0, 45),
        volunteer: b.volunteer === 'yes' ? 'yes' : 'no',
        updates: b.updates === 'off' ? 'off' : 'on',
      }
      requireThat(
        prefs.volunteer !== 'yes' || prefs.vehicle,
        'Add your vehicle before offering to drive.',
      )
      await t.rows('UPDATE members SET prefs=$1,city=$2 WHERE id=$3', [
        JSON.stringify(prefs),
        text(b.city, 2, 64),
        me,
      ])
      return { ok: true }
    }
    case 'erase':
      await t.rows('INSERT INTO closures(member) VALUES($1) ON CONFLICT DO NOTHING', [me])
      return { ok: true }
    case 'retain':
      await t.rows('DELETE FROM closures WHERE member=$1', [me])
      return { ok: true }
    case 'reviewReport':
    case 'hideListing': {
      requireThat(admin(user), 'Operator access required.', 403)
      const reviewed = await t.one(
        'UPDATE reports SET reviewed=true WHERE piece=$1 AND NOT reviewed RETURNING piece',
        [uuid(b.id)],
      )
      requireThat(reviewed, 'Already reviewed.')
      if (b.action === 'hideListing')
        requireThat(
          await t.one(
            "UPDATE pieces SET status='retired' WHERE id=$1 AND status='available' RETURNING id",
            [b.id],
          ),
          'Only available listings can be hidden.',
        )
      return { ok: true }
    }
    case 'star': {
      requireThat(
        +(await t.one('SELECT count(*) n FROM stars WHERE member=$1', [me])).n < 100,
        'Remove an old favourite first.',
      )
      await t.rows(
        "INSERT INTO stars(member,piece) SELECT $1,id FROM pieces WHERE id=$2 AND status='available' ON CONFLICT DO NOTHING",
        [me, uuid(b.id)],
      )
      return { ok: true }
    }
    case 'unstar':
      await t.rows('DELETE FROM stars WHERE member=$1 AND piece=$2', [me, uuid(b.id)])
      return { ok: true }
  }
  return null
}
export async function handoffTools(t, me, job, b) {
  const d = me === job.owner,
    r = me === job.recipient,
    v = me === job.driver
  const allow = (x) => requireThat(x, 'This step is unavailable. Check the latest delivery status.', 409)
  switch (b.action) {
    case 'volunteer': {
      allow((r || d) && job.phase === 'ready')
      const who = await t.one(
        `SELECT m.id FROM members m JOIN pieces p ON p.id=$1 WHERE lower(m.city)=lower(p.city) AND handle=$2 AND prefs->>'volunteer'='yes'`,
        [job.piece, text(b.handle, 3, 30)],
      )
      allow(who && ![job.owner, job.recipient].includes(who.id))
      await t.rows(
        'UPDATE handoffs SET candidate=$1,invite=NULL,expires=NULL,updated=now() WHERE id=$2',
        [who.id, job.id],
      )
      return { ok: true }
    }
    case 'take':
    case 'pass':
      allow(job.candidate === me && job.phase === 'ready')
      await t.rows('UPDATE handoffs SET candidate=NULL,phase=$1,driver=$2,updated=now() WHERE id=$3', [
        b.action === 'take' ? 'assigned' : 'ready',
        b.action === 'take' ? me : null,
        job.id,
      ])
      await t.rows('INSERT INTO activity(job,actor,action) VALUES($1,$2,$3)', [
        job.id,
        me,
        b.action === 'take' ? 'claim' : 'pass',
      ])
      return { ok: true }
    case 'chat':
      allow((d || v || r) && !locked.includes(job.phase))
      await t.rows('INSERT INTO chats(job,author,body) VALUES($1,$2,$3)', [
        job.id,
        me,
        text(b.body, 1, 360),
      ])
      return { ok: true }
    case 'rate':
      allow((d || r) && job.phase === 'complete' && job.driver)
      await t.rows(
        'INSERT INTO reviews(job,author,driver,rating) VALUES($1,$2,$3,$4) ON CONFLICT(job,author) DO UPDATE SET rating=EXCLUDED.rating',
        [job.id, me, job.driver, number(+b.rating, 1, 5)],
      )
      return { ok: true }
    case 'share':
      allow(v && job.phase === 'moving')
      if (b.stop !== true)
        requireThat(
          Number.isFinite(b.lat) &&
            Number.isFinite(b.lon) &&
            Math.abs(b.lat) <= 90 &&
            Math.abs(b.lon) <= 180,
        )
      await t.rows('UPDATE handoffs SET position=$1 WHERE id=$2', [
        b.stop === true
          ? null
          : JSON.stringify({ lat: +b.lat.toFixed(4), lon: +b.lon.toFixed(4), time: Date.now() }),
        job.id,
      ])
      return { ok: true }
    case 'issuePin': {
      allow((d && job.phase === 'assigned') || (r && job.phase === 'moving'))
      if (d)
        requireThat(
          canPickUp({ scheduledAt: +new Date(job.slot) }),
          'Pickup codes open 15 minutes before the agreed time. Reschedule if needed.',
        )
      const pin = makeCode()
      await t.rows(
        "UPDATE handoffs SET pin=$1,pin_until=now()+interval '10 minutes',pin_count=0 WHERE id=$2",
        [pin.digest, job.id],
      )
      return { passcode: pin.code }
    }
    case 'pickup':
    case 'arrive': {
      allow(v && job.phase === (b.action === 'pickup' ? 'assigned' : 'moving'))
      if (b.action === 'pickup') {
        requireThat(
          canPickUp({ scheduledAt: +new Date(job.slot) }),
          'Pickup opens 15 minutes before the agreed time.',
        )
        if (job.previous_job)
          allow(
            (await t.one('SELECT phase FROM handoffs WHERE id=$1 FOR UPDATE', [job.previous_job]))
              ?.phase === 'complete',
          )
      }
      requireThat(
        job.pin && +new Date(job.pin_until) > Date.now() && job.pin_count < 5,
        'Ask for a fresh handoff code.',
        409,
      )
      if (!checkCode(b.pin, job.pin)) {
        await t.rows('UPDATE handoffs SET pin_count=pin_count+1 WHERE id=$1', [job.id])
        return { pinError: 'Incorrect code. Check with the person handing over the furniture.' }
      }
      break
    }
  }
  return null
}
export async function cleanJob(t, job) {
  await t.rows('UPDATE handoffs SET pin=NULL,pin_until=NULL,position=NULL,candidate=NULL WHERE id=$1', [
    job.id,
  ])
  if (['complete', 'damaged', 'cancelled', 'missed'].includes(job.phase)) {
    await t.rows('DELETE FROM chats WHERE job=$1', [job.id])
    await t.rows('UPDATE handoffs SET note=NULL WHERE id=$1', [job.id])
  }
  if (job.phase === 'complete')
    await t.rows("UPDATE handoffs SET updated=now() WHERE previous_job=$1 AND phase='requested'", [
      job.id,
    ])
  if (job.group_id && ['damaged', 'cancelled'].includes(job.phase)) {
    const rest = await t.rows(
      "UPDATE handoffs SET phase='cancelled',updated=now(),pickup=NULL,destination=NULL,pin=NULL,invite=NULL,note=NULL,candidate=NULL WHERE group_id=$1 AND phase IN ('requested','offered','assigned','missed','ready') RETURNING id,piece",
      [job.group_id],
    )
    for (const x of rest) {
      await t.rows("UPDATE pieces SET status='available' WHERE id=$1 AND status='held'", [x.piece])
      await t.rows('DELETE FROM chats WHERE job=$1', [x.id])
      await t.rows("INSERT INTO activity(job,action) VALUES($1,'cancel')", [x.id])
    }
    await t.rows("UPDATE circles SET stage='closed' WHERE id=$1", [job.group_id])
  }
}
