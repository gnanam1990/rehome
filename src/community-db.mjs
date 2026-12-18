import pg from 'pg'
import { mkdir } from 'node:fs/promises'

// The embedded engine uses the same SQL as the managed PostgreSQL service.
export async function database({ url, dir } = {}) {
  let pool, embedded
  if (url) {
    const remote = new URL(url)
    if (!['localhost', '127.0.0.1', '[::1]'].includes(remote.hostname))
      remote.searchParams.set('sslmode', 'verify-full')
    pool = new pg.Pool({
      connectionString: remote.href,
      max: 5,
      connectionTimeoutMillis: 9000,
      statement_timeout: 15000,
    })
    pool.on('error', () => console.error('Postgres connection lost'))
  } else {
    if (!dir) throw Error('Set DATABASE_URL or a durable REHOME_DATA directory')
    if (dir !== ':memory:') await mkdir(dir, { recursive: true, mode: 0o700 })
    const { PGlite } = await import('@electric-sql/pglite')
    embedded = new PGlite(dir === ':memory:' ? undefined : dir)
  }
  function access(client) {
    const rows = async (sql, args = []) => (await client.query(sql, args)).rows
    return { rows, one: async (...a) => (await rows(...a))[0] }
  }
  const conn = access(pool || embedded)
  async function tx(work) {
    if (embedded) return embedded.transaction((t) => work(access(t)))
    const c = await pool.connect()
    try {
      await c.query('BEGIN')
      const v = await work(access(c))
      await c.query('COMMIT')
      return v
    } catch (e) {
      await c.query('ROLLBACK')
      throw e
    } finally {
      c.release()
    }
  }
  await tx(async (t) => {
    for (const sql of schema.split(';').filter((x) => x.trim())) await t.rows(sql)
  })
  return { ...conn, tx, close: () => (pool ? pool.end() : embedded.close()) }
}

const schema = `
CREATE TABLE IF NOT EXISTS members(
 id uuid PRIMARY KEY, handle text UNIQUE NOT NULL, secret text NOT NULL, recovery text UNIQUE NOT NULL,
 city text NOT NULL, joined timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions(
 digest text PRIMARY KEY, member uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 expires timestamptz NOT NULL DEFAULT now()+interval '14 days'
);
CREATE TABLE IF NOT EXISTS pieces(
 id uuid PRIMARY KEY, owner uuid NOT NULL REFERENCES members, title text NOT NULL, kind text NOT NULL,
 city text NOT NULL, width integer NOT NULL, depth integer NOT NULL, height integer NOT NULL,
 price integer NOT NULL, currency text NOT NULL, condition text NOT NULL, notes text NOT NULL,
 photo bytea NOT NULL, status text NOT NULL DEFAULT 'available' CHECK(status IN ('available','held','retired','delivered')),
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS by_city ON pieces(lower(city),status,created);
CREATE INDEX IF NOT EXISTS by_owner ON pieces(owner);
CREATE TABLE IF NOT EXISTS needs(
 id uuid PRIMARY KEY, owner uuid NOT NULL REFERENCES members ON DELETE CASCADE,
 kind text NOT NULL, city text NOT NULL, width integer NOT NULL, depth integer NOT NULL,
 budget integer NOT NULL, currency text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS handoffs(
 id uuid PRIMARY KEY, piece uuid NOT NULL REFERENCES pieces, recipient uuid NOT NULL REFERENCES members,
 driver uuid REFERENCES members, invite text UNIQUE, expires timestamptz,
 phase text NOT NULL CHECK(phase IN ('requested','offered','ready','assigned','moving','arrived','missed','complete','cancelled','damaged')),
 pickup text, destination text, slot timestamptz, note text, updated timestamptz DEFAULT now(), created timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS single_handoff ON handoffs(piece) WHERE phase NOT IN ('cancelled','damaged');
CREATE INDEX IF NOT EXISTS recipient_queue ON handoffs(recipient,updated);
CREATE INDEX IF NOT EXISTS driver_queue ON handoffs(driver,updated);
CREATE TABLE IF NOT EXISTS activity(
 id bigserial PRIMARY KEY, job uuid NOT NULL REFERENCES handoffs ON DELETE CASCADE,
 actor uuid REFERENCES members, action text NOT NULL, happened timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS job_history ON activity(job,id);
CREATE TABLE IF NOT EXISTS reports(
 piece uuid NOT NULL REFERENCES pieces, reporter uuid NOT NULL REFERENCES members,
 reason text NOT NULL, created timestamptz DEFAULT now(), PRIMARY KEY(piece,reporter)
)`
