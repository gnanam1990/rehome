import { OAuth2Client } from 'google-auth-library'
import { randomBytes, createHash, randomUUID } from 'node:crypto'
export const configured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
const digest = (s) => createHash('sha256').update(s).digest('hex')
const nonce = () => randomBytes(32).toString('hex')
const pending = new Map()
export async function google(req, res, url, db, owner, origin, secure) {
  const callback = new URL('/auth/google/callback', origin).href
  const client = new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    callback,
  )
  const redirect = (where, cookies) => {
    res.writeHead(303, { Location: where, 'Set-Cookie': cookies, 'Referrer-Policy': 'no-referrer' })
    res.end()
  }
  const cookie = (name, value, age) =>
    name + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : '')
  const clear = cookie('rehome_flow', '', 0)
  try {
    if (url.pathname === '/auth/google') {
      if (req.headers['sec-fetch-site'] !== 'same-origin') throw Error()
      const state = nonce(),
        browser = nonce(),
        verifier = nonce()
      for (const [key, v] of pending) if (v.until < Date.now()) pending.delete(key)
      if (pending.size >= 500) throw Error()
      pending.set(state, { browser, owner: owner?.id, until: Date.now() + 300000, verifier })
      const location = client.generateAuthUrl({
        scope: ['openid'],
        prompt: 'select_account',
        state,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
      })
      return redirect(location, [cookie('rehome_flow', browser, 300)])
    }
    const state = url.searchParams.get('state'),
      entry = pending.get(state)
    if (
      !entry ||
      entry.until < Date.now() ||
      entry.owner !== owner?.id ||
      !req.headers.cookie?.split(/; */).includes('rehome_flow=' + entry.browser)
    )
      throw Error()
    pending.delete(state)
    const { tokens } = await client.getToken({
      code: url.searchParams.get('code'),
      codeVerifier: entry.verifier,
    })
    const payload = (
      await client.verifyIdToken({ idToken: tokens.id_token, audience: process.env.GOOGLE_CLIENT_ID })
    ).getPayload()
    if (!payload?.sub) throw Error()
    const raw = nonce()
    await db.tx(async (t) => {
      let who = await t.one('SELECT id FROM members WHERE google_id=$1', [payload.sub])
      if (owner) {
        if (who && who.id !== owner.id) throw Error()
        if (!who)
          who = await t.one(
            'UPDATE members SET google_id=$1 WHERE id=$2 AND google_id IS NULL RETURNING id',
            [payload.sub, owner.id],
          )
        if (!who) throw Error()
      } else if (!who) {
        who = await t.one(
          "INSERT INTO members(id,handle,secret,recovery,city,google_id) VALUES($1,$2,$3,$4,'',$5) RETURNING id",
          [
            randomUUID(),
            'member_' + nonce().slice(0, 10),
            nonce() + ':' + nonce() + nonce(),
            digest(nonce()),
            payload.sub,
          ],
        )
      }
      await t.rows('INSERT INTO sessions(digest,member) VALUES($1,$2)', [digest(raw), who.id])
    })
    return redirect('/#giving', [clear, cookie('rehome', raw, 1209600)])
  } catch {
    return redirect('/?signin=retry', [clear])
  }
}
