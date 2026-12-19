import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { catalog } from '../public/demo/catalog.js'
import { selectPieces } from '../public/demo/match.js'
import { planLoads } from '../src/van.mjs'
import { communityServer } from '../src/community-server.mjs'

test('every demo piece has a distinct photo, room measurements and a viable trip', () => {
  assert.equal(catalog.length, 36)
  assert.deepEqual(
    catalog.map((x) => x.id).sort((a, b) => a - b),
    Array.from({ length: 36 }, (_, i) => i + 1),
  )
  assert.equal(new Set(catalog.map((x) => x.title)).size, 36)
  assert.equal(new Set(catalog.map((x) => x.city)).size, 6)
  const counts = Object.values(Object.groupBy(catalog, (p) => p.category))
    .map((group) => group.length)
    .sort()
  assert.deepEqual(counts, [4, 4, 4, 4, 4, 4, 6, 6])
  for (const p of catalog) {
    assert.equal(p.windows.length, 2)
    assert.equal(selectPieces([p], { space: p }).length, 1)
    assert.equal(
      planLoads([{ ...p, slot: '2026-01-01T10:00:00Z' }], {
        width: 220,
        depth: 320,
        height: 210,
        kg: 800,
      }).trips.length,
      1,
    )
    assert.ok(p.price >= 0)
    assert.ok(new Intl.NumberFormat('en', { style: 'currency', currency: p.currency }).format(p.price))
  }
  const free = selectPieces(catalog, { free: true })
  assert.ok(free.length > 0 && free.length < 36)
  assert.deepEqual(
    selectPieces(catalog, { city: 'London', category: 'Outdoor', free: true }).map((p) => p.id),
    [21],
  )
})

test('demo uses only static assets and cannot connect to account or exchange endpoints', async (t) => {
  let touched = false
  const db = new Proxy(
    {},
    {
      get() {
        touched = true
        throw Error('unexpected database query')
      },
    },
  )
  const server = communityServer(db, { secure: false })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((done) => server.close(done)))
  const url = 'http://127.0.0.1:' + server.address().port
  for (const path of [
    '/demo',
    '/demo/',
    '/demo/app.js',
    '/demo/match.js',
    '/demo/catalog.js',
    '/demo/style.css',
    '/van.js',
    '/studio.js',
    ...[1, 2, 3, 4].map((i) => '/demo/collection-' + i + '.webp'),
  ]) {
    const r = await fetch(url + path, { headers: { cookie: 'rehome=' + 'a'.repeat(64) } })
    assert.equal(r.status, 200, path)
    if (path === '/demo' || path === '/demo/') {
      assert.match(r.headers.get('content-type'), /^text\/html/)
      assert.match(r.headers.get('content-security-policy'), /connect-src 'none'/)
      assert.match(r.headers.get('content-security-policy'), /form-action 'none'/)
      const html = await r.text()
      assert.match(html, /Live exchange/)
      assert.doesNotMatch(html, /exchange\.js|\/api\//)
    } else await r.arrayBuffer()
    assert.equal(r.headers.get('set-cookie'), null)
  }
  assert.equal(touched, false)
})
