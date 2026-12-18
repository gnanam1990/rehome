import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../src/community-db.mjs'
import { communityServer } from '../src/community-server.mjs'
import { expireHolds, board, change, account, member, getPhoto, photo } from '../src/community.mjs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

test('new exchange, authenticated handoff and restart', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'rehome-test-'))
  let db = await database({ dir })
  let server
  t.after(async () => {
    if (server?.listening) await new Promise((r) => server.close(r))
    await db.close()
    await rm(dir, { recursive: true, force: true })
  })
  assert.deepEqual((await board(db, null)).entries, [])
  const credentials = { handle: 'north', password: 'test-only-phrase-778', city: 'Paris' }
  const first = await account(db, 'register', credentials)
  const donor = await member(db, first.token)
  const newUser = async (handle) =>
    member(db, (await account(db, 'register', { ...credentials, handle })).token)
  const a = await newUser('south'),
    b = await newUser('west'),
    c = await newUser('east')
  const p = await sharp({ create: { width: 120, height: 100, channels: 3, background: 'navy' } })
    .jpeg()
    .withMetadata()
    .toBuffer()
  const data = 'data:image/jpeg;base64,' + p.toString('base64')
  const details = {
    kind: 'chair',
    city: 'Paris',
    currency: 'EUR',
    amount: 0,
    width: 80,
    depth: 80,
    height: 90,
    condition: 'Used',
    notes: '',
    title: 'Wood chair',
  }
  const publish = () => change(db, donor, { action: 'publish', ...details, photo: data })
  const act = (who, id, action, rest = {}) => change(db, who, { id, action, ...rest })
  const request = (who, id) => act(who, id, 'request', { price: 0, currency: 'EUR' })
  await t.test('validation, metadata removal and matching', async () => {
    await assert.rejects(photo('data:image/png;base64,bm90YXBpY3R1cmU='))
    const result = await photo(data)
    assert.equal((await sharp(result).metadata()).exif, undefined)
    await change(db, a, { action: 'need', ...details })
    await publish()
    assert.equal((await board(db, a)).needs[0].matches.length, 1)
    assert.equal((await board(db, null, 'Rome')).entries.length, 0)
  })
  const item = (await board(db, null)).entries[0]
  let job
  await t.test('only one simultaneous request wins', async () => {
    await assert.rejects(request(donor, item.id))
    const wins = await Promise.allSettled([request(a, item.id), request(a, item.id)])
    assert.equal(wins.filter((w) => w.status === 'fulfilled').length, 1)
    job = wins.find((w) => w.status === 'fulfilled').value.id
    assert.equal(await getPhoto(db, item.id, b), undefined)
    assert.equal((await board(db, b)).jobs.length, 0)
    await assert.rejects(act(b, job, 'offer'))
    await assert.rejects(act(donor, item.id, 'retire'))
  })
  const offer = () =>
    act(donor, job, 'offer', {
      address: 'Pickup private',
      slot: new Date(Date.now() + 3600000).toISOString(),
    })
  const accept = () => act(a, job, 'accept', { address: 'Destination private' })
  const invite = () => act(a, job, 'invite')
  const claim = (who, code) => act(who, null, 'claim', { code })
  await t.test('privacy, expiry, role gates and single-use invite', async () => {
    await offer()
    await accept()
    assert.equal((await board(db, a)).jobs[0].pickup, null)
    assert.equal((await board(db, donor)).jobs[0].destination, null)
    const old = await invite()
    await db.rows("UPDATE handoffs SET expires=now()-interval '1 minute' WHERE id=$1", [job])
    await assert.rejects(claim(b, old.code))
    const { code } = await invite()
    await assert.rejects(claim(donor, code))
    await claim(b, code)
    await assert.rejects(claim(c, code))
    assert.equal((await board(db, b)).jobs[0].pickup, 'Pickup private')
    await assert.rejects(act(a, job, 'pickup'))
    await assert.rejects(act(b, job, 'confirm'))
  })
  await t.test('miss, reschedule, deliver and erase addresses', async () => {
    await act(b, job, 'miss', { note: 'Gate closed' })
    assert.equal((await board(db, b)).jobs.length, 0)
    await offer()
    await accept()
    await claim(c, (await invite()).code)
    await assert.rejects(act(c, job, 'pickup'), /15 minutes/)
    await assert.rejects(act(donor, job, 'issuePin'), /15 minutes/)
    await db.rows('UPDATE handoffs SET slot=now() WHERE id=$1', [job])
    await act(a, job, 'chat', { body: 'Meet at the loading dock' })
    assert.equal((await board(db, c)).jobs[0].messages.length, 1)
    await assert.rejects(act(c, job, 'issuePin'))
    const pick = (await act(donor, job, 'issuePin')).passcode
    assert.ok((await act(c, job, 'pickup', { pin: 'bad' })).pinError)
    await act(c, job, 'pickup', { pin: pick })
    await act(c, job, 'share', { lat: 11.1, lon: 70.8 })
    assert.equal((await board(db, a)).jobs[0].position.lat, 11.1)
    await assert.rejects(act(c, job, 'arrive', { pin: pick }))
    await act(c, job, 'retry', { note: 'Rescheduled' })
    await act(c, job, 'arrive', { pin: (await act(a, job, 'issuePin')).passcode })
    await act(a, job, 'confirm')
    assert.deepEqual((await board(db, c)).jobs[0].messages, [])
    await act(a, job, 'rate', { rating: 5 })
    assert.equal((await board(db, a)).jobs[0].rating, 5)
    assert.equal((await board(db, c)).jobs[0].destination, null)
    assert.equal((await board(db, a)).jobs[0].phase, 'complete')
    await assert.rejects(act(donor, job, 'cancel'))
  })
  await t.test(
    'cancel reopens stock, damage removes it, saved need still matches a replacement',
    async () => {
      const second = await publish()
      await act(a, (await request(a, second.id)).id, 'cancel')
      await act(donor, (await request(a, second.id)).id, 'damage')
      const spare = await publish()
      assert.deepEqual(
        (await board(db, a)).needs[0].matches.map((x) => x.id),
        [spare.id],
      )
    },
  )
  await t.test('new process storage, recovery codes and session invalidation', async () => {
    await db.close()
    db = await database({ dir })
    assert.equal((await board(db, null)).entries.length, 1)
    assert.equal((await member(db, first.token)).handle, 'north')
    await account(db, 'recover', {
      ...credentials,
      code: first.data.recovery,
      password: 'a-different-test-phrase',
    })
    await assert.rejects(account(db, 'recover', { ...credentials, code: first.data.recovery }))
    assert.equal(await member(db, first.token), null)
  })
  await t.test('unanswered requests expire once, leaving newer requests untouched', async () => {
    const piece = (await board(db, null)).entries[0]
    const stale = await request(a, piece.id)
    assert.equal(await expireHolds(db), 0)
    await db.rows("UPDATE handoffs SET updated=now()-interval '25 hours' WHERE id=$1", [stale.id])
    assert.equal(await expireHolds(db), 1)
    assert.equal(await expireHolds(db), 0)
    const renewed = await request(b, piece.id)
    await act(donor, renewed.id, 'offer', {
      address: 'Private door',
      slot: new Date(Date.now() + 3600000).toISOString(),
    })
    await act(b, renewed.id, 'accept', { address: 'Other door' })
    await act(b, renewed.id, 'invite')
    await db.rows("UPDATE handoffs SET slot=now()-interval '25 hours' WHERE id=$1", [renewed.id])
    assert.equal(await expireHolds(db), 1)
    const row = await db.one('SELECT phase,invite,pickup,destination FROM handoffs WHERE id=$1', [
      renewed.id,
    ])
    assert.deepEqual(row, { phase: 'cancelled', invite: null, pickup: null, destination: null })
    assert.equal((await board(db, null)).entries[0].id, piece.id)
  })
  await t.test('HTTP rejects cross-origin and anonymous changes', async () => {
    server = communityServer(db, { secure: false })
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    const origin = 'http://127.0.0.1:' + server.address().port
    const options = {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'x-rehome': '1' },
      body: '{}',
    }
    assert.equal((await fetch(origin + '/api/change', options)).status, 401)
    options.headers.origin = 'https://other.invalid'
    assert.equal((await fetch(origin + '/api/account', options)).status, 403)
    assert.equal((await fetch(origin + '/api/board')).status, 200)
    const home = await (await fetch(origin + '/')).text()
    assert.match(home, /List furniture/)
    assert.doesNotMatch(home, /Oak Park|Another home/i)
    for (const resource of ['/REHOME.html', '/.env', '/src/server.mjs']) {
      assert.equal((await fetch(origin + resource)).status, 404)
    }
    const licence = await fetch(origin + '/source-license.txt')
    assert.match(licence.headers.get('content-type'), /text\/plain/)
    assert.match(await licence.text(), /OPEN FONT LICENSE/i)
    const css = await (await fetch(origin + '/theme.css')).text()
    assert.match(css, /prefers-reduced-motion/)
    assert.doesNotMatch(css, /italic|Newsreader|Instrument Serif/i)
    await change(db, c, { action: 'need', ...details, currency: 'INR' })
    assert.equal((await board(db, c)).needs[0].matches[0].price, 0)
  })

  await t.test('three households pass a chair forward only after consent', async () => {
    const x = await change(db, donor, {
      ...details,
      action: 'publish',
      width: 100,
      photo: data,
      gallery: [data],
      kg: 24,
    })
    assert.ok(await getPhoto(db, x.id, null, 1))
    const y = await change(db, b, { ...details, action: 'publish', width: 65, photo: data })
    const group = await act(donor, null, 'circle', { title: 'Local furniture bank', piece: x.id })
    for (const [who, piece, width] of [
      [b, y.id, 112],
      [c, '', 70],
    ])
      await act(who, null, 'joinCircle', { code: group.groupCode, piece, width, depth: 95 })
    const team = (await board(db, b)).groups[0].id
    await act(donor, team, 'propose')
    assert.equal((await board(db, b)).groups[0].plan.length, 2)
    await assert.rejects(act(a, team, 'approveCircle'))
    for (const who of [donor, b]) await act(who, team, 'approveCircle')
    assert.ok((await board(db, null)).entries.some((i) => i.id === x.id))
    await act(c, team, 'approveCircle')
    const chain = (await board(db, b)).jobs.filter((j) => j.group_id === team)
    assert.equal(chain.length, 2)
    const second = chain.find((j) => j.piece === y.id)
    await assert.rejects(
      act(b, second.id, 'offer', {
        address: 'First address',
        slot: new Date(Date.now() + 360000).toISOString(),
      }),
      /previous household/,
    )
    await act(c, second.id, 'cancel')
    assert.equal((await board(db, null)).entries.filter((i) => [x.id, y.id].includes(i.id)).length, 2)
  })
  await t.test('volunteer directory requires opt in and explicit acceptance', async () => {
    await act(c, null, 'profile', { name: 'Driver', city: 'Paris', vehicle: 'Van', volunteer: 'yes' })
    assert.equal((await board(db, donor)).volunteers[0].handle, c.handle)
    const x = await publish()
    await act(a, x.id, 'star')
    const h = await request(a, x.id)
    await act(donor, h.id, 'offer', {
      slot: new Date(Date.now() + 600000).toISOString(),
      address: 'A test address',
    })
    await act(a, h.id, 'accept', { address: 'A test location' })
    await act(a, h.id, 'volunteer', { handle: c.handle })
    assert.equal((await board(db, c)).invitations[0].pickup, undefined)
    await assert.rejects(act(b, h.id, 'take'))
    await act(c, h.id, 'take')
    assert.equal((await board(db, c)).jobs.find((j) => j.id === h.id).pickup, 'A test address')
    await act(a, h.id, 'cancel')
    assert.equal((await board(db, a)).stars[0].status, 'available')
  })
})
