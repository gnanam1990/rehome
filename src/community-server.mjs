import { google, configured } from './google.mjs'
import { inventory } from './community.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { database } from './community-db.mjs'
import {
  expireHolds,
  account,
  member,
  signout,
  board,
  change,
  getPhoto,
  requireThat,
} from './community.mjs'

const assets = {
  '/demo': 'public/demo/index.html',
  '/demo/': 'public/demo/index.html',
  ...Object.fromEntries(
    [
      'style.css',
      'app.js',
      'catalog.js',
      'match.js',
      'collection-1.webp',
      'collection-2.webp',
      'collection-3.webp',
      'collection-4.webp',
    ].map((name) => ['/demo/' + name, 'public/demo/' + name]),
  ),
  '/leaflet.js': 'node_modules/leaflet/dist/leaflet-src.esm.js',
  '/leaflet.css': 'node_modules/leaflet/dist/leaflet.css',
  '/three.module.js': 'node_modules/three/build/three.module.js',
  '/three.core.js': 'node_modules/three/build/three.core.js',
  '/van.js': 'src/van.mjs',
  '/updates.js': 'public/community/updates.js',
  '/signals.js': 'public/community/signals.js',
  '/roads.js': 'public/community/roads.js',
  '/studio.js': 'public/community/studio.js',
  '/extras.css': 'public/community/extras.css',
  '/app.webmanifest': 'public/community/app.webmanifest',
  '/worker.js': 'public/community/worker.js',
  '/icon.svg': 'public/community/icon.svg',
  '/': 'public/community/index.html',
  '/armchair.webp': 'public/community/armchair.webp',
  '/theme.css': 'public/community/theme.css',
  '/exchange.js': 'public/community/exchange.js',
  '/models.js': 'public/community/models.js',
  '/source-license.txt': 'node_modules/@fontsource-variable/source-sans-3/LICENSE',
  '/source.woff2':
    'node_modules/@fontsource-variable/source-sans-3/files/source-sans-3-latin-wght-normal.woff2',
  '/transformers.js': 'node_modules/@huggingface/transformers/dist/transformers.min.js',
  '/ort.mjs': 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs',
  '/ort.wasm': 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm',
}
const types = {
  svg: 'image/svg+xml',
  webmanifest: 'application/manifest+json',
  txt: 'text/plain; charset=utf-8',
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  webp: 'image/webp',
  js: 'text/javascript',
  mjs: 'text/javascript',
  woff2: 'font/woff2',
  wasm: 'application/wasm',
}
async function parse(req, limit) {
  requireThat(
    req.headers['content-type']?.split(';')[0] === 'application/json' && req.headers['x-rehome'] === '1',
    'Use the REHOME form.',
    415,
  )
  let size = 0,
    body = []
  for await (const chunk of req) {
    size += chunk.length
    requireThat(size <= limit, 'Your upload is too large.', 413)
    body.push(chunk)
  }
  try {
    const obj = JSON.parse(Buffer.concat(body))
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj
  } catch {}
  requireThat(false, 'Invalid request.')
}
export function communityServer(db, { secure = true, origin, proxy = false } = {}) {
  const hits = new Map()
  let inFlight = 0
  function throttle(key, cap) {
    const now = Date.now()
    if (hits.size > 2500) for (const [k, v] of hits) if (v.end < now) hits.delete(k)
    requireThat(hits.size < 10000 || hits.has(key), 'Service busy.', 429)
    let slot = hits.get(key)
    if (!slot || slot.end < now) {
      slot = { n: 0, end: now + 60000 }
      hits.set(key, slot)
    }
    requireThat(++slot.n <= cap, 'Too many requests. Please wait a minute.', 429)
  }
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(), camera=()')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; style-src 'self'; font-src 'self'; img-src 'self' https://tile.openstreetmap.org blob: data:; connect-src 'self' blob: data: https://huggingface.co https://*.huggingface.co https://*.hf.co; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    )
    const send = (status, data, mime = 'application/json') => {
      res.writeHead(status, { 'Content-Type': mime })
      res.end(mime === 'application/json' ? JSON.stringify(data) : data)
    }
    try {
      const url = new URL(req.url, 'http://rehome.local'),
        path = url.pathname
      const get = req.method === 'GET' || req.method === 'HEAD'
      if (get && Object.hasOwn(assets, path)) {
        const file = assets[path]
        const out = await readFile(new URL('../' + file, import.meta.url))
        if (file === 'public/demo/index.html') {
          res.setHeader(
            'Content-Security-Policy',
            "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          )
          res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()')
        }
        if (path !== '/')
          res.setHeader(
            'Cache-Control',
            /woff2|wasm|webp/.test(path) ? 'public, max-age=86400' : 'no-cache',
          )
        return send(200, out, types[file.endsWith('.html') ? 'html' : path.split('.').at(-1)])
      }
      if (get && path === '/healthz') {
        await db.one('SELECT 1')
        return send(200, { ok: true })
      }
      const ip =
        (proxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress
      const token = req.headers.cookie?.match(/(?:^|;\s*)rehome=([a-f0-9]{64})(?:;|$)/)?.[1]
      if (get) {
        throttle('get' + ip, 600)
        const actor = await member(db, token)
        if (path === '/api/inventory')
          return send(200, await inventory(db, actor, url.searchParams.get('cursor')))
        if (configured() && origin && ['/auth/google', '/auth/google/callback'].includes(path))
          return await google(req, res, url, db, actor, origin, secure)
        if (path === '/api/board')
          return send(200, {
            google: configured() && !!origin,
            ...(await board(
              db,
              actor,
              url.searchParams.get('city') || '',
              Number(url.searchParams.get('page') || 0),
            )),
          })
        const img = path.match(/^\/photo\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/)
        if (img) {
          const raw = await getPhoto(db, img[1], actor, Number(url.searchParams.get('extra') || 0))
          if (raw?.length) return send(200, Buffer.from(raw), 'image/webp')
        }
        return send(404, { error: 'Not found.' })
      }
      requireThat(req.method === 'POST', 'Method not allowed.', 405)
      const expected = origin
        ? new URL(origin).origin
        : (secure ? 'https' : 'http') + '://' + req.headers.host
      requireThat(req.headers.origin === expected, 'Check your site address.', 403)
      const cookie = (value) =>
        res.setHeader(
          'Set-Cookie',
          'rehome=' +
            value +
            '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
            (value ? 1209600 : 0) +
            (secure ? '; Secure' : ''),
        )
      if (path === '/api/account') {
        const b = await parse(req, 2400)
        if (b.action === 'logout') {
          if (token) await signout(db, token)
          cookie('')
          return send(200, {})
        }
        requireThat(['login', 'register', 'recover'].includes(b.action))
        throttle('auth' + ip, 16)
        throttle('user' + String(b.handle).toLowerCase().trim(), 10)
        requireThat(inFlight < 3, 'Please try again shortly.', 429)
        inFlight++
        try {
          const r = await account(db, b.action, b)
          cookie(r.token)
          return send(200, r.data)
        } finally {
          inFlight--
        }
      }
      if (path === '/api/change') {
        const actor = await member(db, token)
        requireThat(actor, 'Sign in again to continue.', 401)
        throttle('change' + actor.id, 60)
        const b = await parse(req, 10500000)
        if (b.photo || b.gallery) throttle('photo' + ip, 15)
        return send(200, await change(db, actor, b))
      }
      send(404, { error: 'Not found.' })
    } catch (e) {
      const status = Number.isInteger(e?.status) && e.status >= 400 && e.status < 500 ? e.status : 500
      if (status === 500) console.error('Request failed', e.code || e.name)
      send(status, {
        error: status === 500 ? 'Could not complete this request. Please retry.' : e.message,
      })
    }
  })
  server.requestTimeout = 30000
  return server
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env
  if (env.RENDER && !env.DATABASE_URL)
    throw Error('Configure PostgreSQL. Container storage is temporary.')
  const db = await database({ url: env.DATABASE_URL, dir: env.REHOME_DATA || 'private/community' })
  await expireHolds(db)
  const timer = setInterval(
    () => expireHolds(db).catch(() => console.error('Hold cleanup failed')),
    300000,
  )
  timer.unref()
  const port = Number(env.PORT || 3200)
  const server = communityServer(db, {
    secure: !!env.RENDER || env.PUBLIC_ORIGIN?.startsWith('https://') || false,
    origin: env.PUBLIC_ORIGIN || env.RENDER_EXTERNAL_URL,
    proxy: !!env.RENDER,
  })
  server.listen(port, env.RENDER || env.BIND_ALL === '1' ? '0.0.0.0' : '127.0.0.1', () =>
    console.log('REHOME listening on ' + port),
  )
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => server.close(() => db.close()))
}
