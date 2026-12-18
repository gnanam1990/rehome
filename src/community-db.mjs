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
);
ALTER TABLE members ADD COLUMN IF NOT EXISTS prefs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE members ADD COLUMN IF NOT EXISTS google_id text;
CREATE UNIQUE INDEX IF NOT EXISTS google_subject ON members(google_id);
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS kg integer;
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS access_note text DEFAULT '';
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;
ALTER TABLE handoffs ADD COLUMN IF NOT EXISTS candidate uuid REFERENCES members;
ALTER TABLE pieces ADD COLUMN IF NOT EXISTS area jsonb;
ALTER TABLE handoffs ADD COLUMN IF NOT EXISTS pin text;
ALTER TABLE handoffs ADD COLUMN IF NOT EXISTS pin_until timestamptz;
ALTER TABLE handoffs ADD COLUMN IF NOT EXISTS pin_count integer DEFAULT 0;
ALTER TABLE handoffs ADD COLUMN IF NOT EXISTS position jsonb;
ALTER TABLE handoffs ADD COLUMN IF NOT EXISTS group_id uuid;
ALTER TABLE handoffs ADD COLUMN IF NOT EXISTS previous_job uuid;
CREATE TABLE IF NOT EXISTS galleries(piece uuid REFERENCES pieces ON DELETE CASCADE,seq integer,photo bytea NOT NULL,PRIMARY KEY(piece,seq));
CREATE TABLE IF NOT EXISTS stars(member uuid REFERENCES members ON DELETE CASCADE,piece uuid REFERENCES pieces ON DELETE CASCADE,PRIMARY KEY(member,piece));
CREATE TABLE IF NOT EXISTS chats(id bigserial PRIMARY KEY,job uuid REFERENCES handoffs ON DELETE CASCADE,author uuid REFERENCES members,body text NOT NULL,posted timestamptz DEFAULT now());
CREATE INDEX IF NOT EXISTS chats_job ON chats(job,id);
CREATE TABLE IF NOT EXISTS reviews(job uuid REFERENCES handoffs ON DELETE CASCADE,author uuid REFERENCES members,driver uuid REFERENCES members,rating integer CHECK(rating BETWEEN 1 AND 5),PRIMARY KEY(job,author));
CREATE TABLE IF NOT EXISTS circles(id uuid PRIMARY KEY,owner uuid REFERENCES members,title text NOT NULL,city text NOT NULL,kind text NOT NULL,stage text DEFAULT 'open',token text UNIQUE,plan jsonb,expires timestamptz DEFAULT now()+interval '7 days');
CREATE TABLE IF NOT EXISTS participants(team uuid REFERENCES circles ON DELETE CASCADE,member uuid REFERENCES members,piece uuid REFERENCES pieces,revision integer,w integer,d integer,approved boolean DEFAULT false,PRIMARY KEY(team,member));
CREATE INDEX IF NOT EXISTS participant_lookup ON participants(member);
CREATE TABLE IF NOT EXISTS closures(member uuid PRIMARY KEY REFERENCES members ON DELETE CASCADE,requested timestamptz default now());
ALTER TABLE reports ADD COLUMN IF NOT EXISTS reviewed boolean DEFAULT false`
