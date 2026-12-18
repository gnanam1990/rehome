import { randomUUID, randomBytes, createHash } from 'node:crypto'
import { planChain } from './chain.mjs'
import { requireThat, text, number, uuid } from './community.mjs'

const hash = (s) => createHash('sha256').update(s).digest('hex')
const slots = async (t, team) =>
  t.rows(
    `SELECT a.member AS id,m.handle,a.w,a.d,a.approved,a.piece,a.revision,
p.status,p.title,p.width,p.depth,p.revision AS current_rev FROM participants a JOIN members m ON m.id=a.member LEFT JOIN pieces p ON p.id=a.piece WHERE a.team=$1 ORDER BY a.member`,
    [team],
  )
export async function myCircles(db, me) {
  const list = await db.rows(
    `SELECT c.id,c.owner=$1 AS host,c.title,c.city,c.kind,c.stage,c.plan,c.expires
 FROM participants a JOIN circles c ON a.team=c.id WHERE a.member=$1 AND (c.expires>now() OR c.stage='booked') ORDER BY expires DESC LIMIT 12`,
    [me],
  )
  for (const c of list) {
    const members = await slots(db, c.id)
    c.members = members.map((x) => ({
      mine: x.id === me,
      name: x.handle,
      approved: x.approved,
      offer: x.title,
      w: x.w,
      d: x.d,
    }))
    c.plan = (c.plan || []).map((x) => ({
      from: members.find((y) => y.id === x.from)?.handle,
      to: members.find((y) => y.id === x.to)?.handle,
      title: members.find((y) => y.piece === x.piece)?.title,
    }))
  }
  return list
}

export async function circle(t, me, b) {
  const id = randomUUID()
  if (b.action === 'circle') {
    const p = await t.one(
      "SELECT * FROM pieces WHERE id=$1 AND owner=$2 AND status='available' AND price=0 FOR UPDATE",
      [uuid(b.piece), me],
    )
    requireThat(p, 'Start with a free, available listing.')
    const code = randomBytes(20).toString('hex')
    requireThat(
      +(
        await t.one(
          "SELECT count(*) n FROM circles WHERE owner=$1 AND stage IN ('open','review') AND expires>now()",
          [me],
        )
      ).n < 6,
      'You already have six groups in progress.',
    )
    await t.rows('INSERT INTO circles(id,owner,title,city,kind,token) VALUES($1,$2,$3,$4,$5,$6)', [
      id,
      me,
      text(b.title, 3, 60),
      p.city,
      p.kind,
      hash(code),
    ])
    await t.rows('INSERT INTO participants(team,member,piece,revision) VALUES($1,$2,$3,$4)', [
      id,
      me,
      p.id,
      p.revision,
    ])
    return { groupCode: code }
  }
  const join = b.action === 'joinCircle'
  const c = await t.one(
    "SELECT * FROM circles WHERE expires>now() AND stage IN ('open','review') AND " +
      (join ? 'token' : 'id') +
      '=$1 FOR UPDATE',
    [join ? hash(text(b.code, 40, 40)) : uuid(b.id)],
  )
  requireThat(c, 'Invitation expired or exchange closed.', 409)
  const members = await slots(t, c.id)
  if (join) {
    requireThat(
      c.stage === 'open' && members.length < 7 && !members.some((m) => m.id === me),
      'Group closed, full or already joined.',
    )
    const w = number(+b.width, 1),
      d = number(+b.depth, 1)
    let item
    if (b.piece) {
      item = await t.one(
        "SELECT * FROM pieces WHERE id=$1 AND owner=$2 AND status='available' AND price=0 AND kind=$3 AND lower(city)=lower($4) FOR UPDATE",
        [uuid(b.piece), me, c.kind, c.city],
      )
      requireThat(
        item && item.width <= w && item.depth <= d,
        'Offer a free piece of the same kind in the same city that fits your space.',
      )
    } else
      requireThat(!members.some((m) => !m.piece), 'One home already needs a piece without giving one.')
    await t.rows('INSERT INTO participants(team,member,piece,revision,w,d) VALUES($1,$2,$3,$4,$5,$6)', [
      c.id,
      me,
      item?.id || null,
      item?.revision || null,
      w,
      d,
    ])
    return { ok: true }
  }
  requireThat(
    members.some((m) => m.id === me),
    'This group is private.',
    403,
  )
  if (b.action === 'leaveCircle') {
    if (c.owner === me)
      await t.rows("UPDATE circles SET stage='closed',token=NULL,expires=now() WHERE id=$1", [c.id])
    else {
      await t.rows('DELETE FROM participants WHERE member=$1 AND team=$2', [me, c.id])
      await t.rows("UPDATE circles SET stage='open',plan=NULL WHERE id=$1", [c.id])
      await t.rows('UPDATE participants SET approved=false WHERE team=$1', [c.id])
    }
    return { ok: true }
  }
  const pieces = members.filter((x) => x.piece).map((x) => x.piece)
  const locked = await t.rows(
    "SELECT id,revision FROM pieces WHERE id=ANY($1::uuid[]) AND status='available' AND price=0 ORDER BY id FOR UPDATE",
    [pieces],
  )
  requireThat(
    members.every((m) => !m.piece || locked.some((p) => p.id === m.piece && p.revision === m.revision)),
    'An offer changed. Close this group and start a new one.',
    409,
  )
  if (b.action === 'propose') {
    requireThat(
      c.owner === me && c.stage === 'open' && members.some((m) => !m.piece),
      'Wait for a household with no piece to join.',
    )
    const path = planChain(
      members.map((m) => ({
        id: m.id,
        item: m.piece ? { id: m.piece, width: m.width, depth: m.depth } : null,
        need: m.w ? { width: m.w, depth: m.d } : null,
      })),
    )
    requireThat(path.length, 'No sequence fits all required spaces. Check the measurements.')
    await t.rows("UPDATE circles SET stage='review',plan=$1 WHERE id=$2", [JSON.stringify(path), c.id])
    return { ok: true }
  }
  requireThat(c.stage === 'review' && b.action === 'approveCircle', 'Review the current plan first.')
  await t.rows('UPDATE participants SET approved=true WHERE team=$1 AND member=$2', [c.id, me])
  if (members.every((x) => x.approved || x.id === me)) {
    let previous = null
    for (const move of c.plan) {
      const job = randomUUID()
      await t.rows("UPDATE pieces SET status='held' WHERE id=$1", [move.piece])
      await t.rows(
        "INSERT INTO handoffs(id,piece,recipient,phase,group_id,previous_job) VALUES($1,$2,$3,'requested',$4,$5)",
        [job, move.piece, move.to, c.id, previous],
      )
      await t.rows("INSERT INTO activity(job,actor,action) VALUES($1,$2,'request')", [job, move.to])
      previous = job
    }
    await t.rows("UPDATE circles SET stage='booked',token=NULL WHERE id=$1", [c.id])
  }
  return { ok: true }
}
