import { phase3Schema, phase3Tables } from './phase3.ts';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { config } from './config.ts';

export type Row = Record<string, any>;
export interface Q { q(sql: string, params?: unknown[]): Promise<Row[]>; one(sql: string, params?: unknown[]): Promise<Row | undefined> }
/** `kept` remembers what public pages read, `brief` who is signed in. Any change made through this app clears both at once. */
export interface Db extends Q { kept: Q; brief: Q; tx<T>(fn: (t: Q) => Promise<T>): Promise<T>; exec(sql: string): Promise<void>; close(): Promise<void> }

const wrap = (run: (s: string, p: unknown[]) => Promise<{ rows: any[] }>): Q => ({
  q: async (s, p = []) => (await run(s, p)).rows,
  one: async (s, p = []) => (await run(s, p)).rows[0],
});

/**
 * The database is far away, so each question to it costs time. This remembers answers in memory.
 * Up to `fresh` ms an answer is used as it is. Up to `old` ms it is used once more while a new one is fetched.
 * Never use it for private work queues or inside a transaction.
 */
function remember(run: Q['q'], fresh: number, old: number) {
  const m = new Map<string, { at: number; busy: boolean; rows: Promise<Row[]> }>();
  const fetch = (key: string, s: string, p: unknown[]) => {
    const e = { at: Date.now(), busy: false, rows: run(s, p) };
    e.rows.catch(() => { if (m.get(key) === e) m.delete(key) });
    return e;
  };
  const q = async (s: string, p: unknown[] = []) => {
    const key = s + JSON.stringify(p), age = Date.now() - (m.get(key)?.at ?? 0);
    let e = m.get(key);
    if (!e || age > old) {
      e = fetch(key, s, p); m.delete(key); m.set(key, e);
      if (m.size > 500) m.delete(m.keys().next().value!);
    } else if (age > fresh && !e.busy) {
      const was = e; was.busy = true;
      const next = fetch(key, s, p);
      // If something changed meanwhile, the old entry is gone and this answer may be too old to keep.
      next.rows.then(() => { if (m.get(key) === was) m.set(key, next) }, () => { was.busy = false });
    }
    return (await e.rows).map(r => ({ ...r }));
  };
  return { q, one: async (s: string, p: unknown[] = []) => (await q(s, p))[0], clear: () => m.clear() };
}
/** The connection failed, not the statement. PostgreSQL gives its own errors a severity. */
const lost = (e: any) => !e?.severity || /^(57P0|08)/.test(e.code ?? '');
const changes = (s: string, r: any) => !/^\s*SELECT\b/i.test(s) && (r.rowCount ?? r.affectedRows) !== 0;

/** Turns the DATABASE_ settings into a checked, encrypted connection. The messages never repeat the address or password. */
export function connection(url: string, env: Record<string, string | undefined> = process.env): pg.PoolConfig & { schema: string } {
  let u: URL;
  try { u = new URL(url) } catch { throw new Error('DATABASE_URL is not a valid address. Copy the "Session pooler" string from Connect in your Supabase dashboard.') }
  if (!/^postgres(ql)?:$/.test(u.protocol)) throw new Error('DATABASE_URL must start with postgresql://. The https:// project address is not the database address.');
  if (env.DATABASE_PASSWORD) u.password = encodeURIComponent(env.DATABASE_PASSWORD);
  // A password pasted into the address may hold a bare % sign, which is not valid there.
  else u.password = u.password.replace(/%(?![0-9a-f]{2})/gi, '%25');
  if (/^(\[|%5B).*(\]|%5D)$/i.test(u.password)) throw new Error('Put your database password in DATABASE_PASSWORD.');
  if (u.port === '6543') throw new Error('Use the Session pooler (port 5432), not the Transaction pooler (port 6543).');
  const schema = env.DATABASE_SCHEMA || 'aipc';
  if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('DATABASE_SCHEMA may hold small letters, numbers and _ only.');
  // Supabase can show the "public" schema on the internet through its Data API. Our tables hold private details.
  const supabase = /\.supabase\.(co|com)$/.test(u.hostname);
  if (supabase && schema === 'public') throw new Error('Do not use the public schema on Supabase. Keep DATABASE_SCHEMA=aipc.');
  for (const k of ['sslmode', 'sslrootcert', 'uselibpqcompat']) u.searchParams.delete(k);
  let ssl: pg.PoolConfig['ssl'];
  const pem = env.DATABASE_CA?.replace(/\\n/g, '\n');
  if (!['localhost', '127.0.0.1', '[::1]', ''].includes(u.hostname)) {
    const ca = !pem && env.DATABASE_CA_FILE ? resolve(config.root, env.DATABASE_CA_FILE) : '';
    if (ca && !existsSync(ca)) throw new Error('The file in DATABASE_CA_FILE is missing. Download it from Database Settings, SSL Configuration in Supabase.');
    if (supabase && !ca && !pem) throw new Error('Set DATABASE_CA_FILE to the certificate you downloaded from Supabase.');
    ssl = { rejectUnauthorized: true, ...(pem ? { ca: pem } : ca ? { ca: readFileSync(ca, 'utf8') } : {}) };
  }
  return { connectionString: u.href, ssl, max: Number(env.DATABASE_POOL) || 10, connectionTimeoutMillis: 15_000, min: 2, idleTimeoutMillis: 300_000, keepAlive: true, schema };
}

/** Your own PostgreSQL server when a URL is given, otherwise the PostgreSQL engine built into the app. */
export async function openDb(url = config.databaseUrl, memory = false): Promise<Db> {
  let db: Db, forget = () => {};
  /** Runs one statement, and clears what is remembered when it changed something. */
  const told = async (s: string, run: Promise<any>) => { const r = await run; if (changes(s, r)) forget(); return r };
  if (url) {
    const { schema: name, ...opts } = connection(url);
    const pool = new pg.Pool({ ...opts, onConnect: async (c: pg.ClientBase) => { await c.query(`SET search_path TO ${name}`) } } as pg.PoolConfig);
    // A dropped idle connection is replaced on the next request. Without this it would stop the site.
    pool.on('error', e => console.error('Database connection dropped:', e.message));
    try { await pool.query(`CREATE SCHEMA IF NOT EXISTS ${name}`) } catch (e) { await pool.end(); throw e }
    // A read is safe to repeat, so a dropped or silent connection gets one more try on a new one.
    const ask = async (s: string, p: unknown[]) => {
      if (!/^\s*SELECT\b/i.test(s)) return pool.query(s, p);
      const read = { text: s, values: p, query_timeout: /\bfiles\b/.test(s) ? 60_000 : 8_000 } as pg.QueryConfig;
      try { return await pool.query(read) } catch (e) { if (!lost(e)) throw e; return pool.query(read) }
    };
    const base = wrap((s, p) => told(s, ask(s, p))), kept = remember(base.q, 60_000, 600_000), brief = remember(base.q, 30_000, 30_000);
    forget = () => { kept.clear(); brief.clear() };
    db = {
      ...base, kept, brief,
      exec: async s => { try { await pool.query(s) } finally { forget() } },
      close: () => pool.end(),
      async tx(fn) {
        const c = await pool.connect();
        // While we hold a connection the pool does not listen for its errors. Unheard, one would stop the whole site.
        const drop = (e: Error) => console.error('Database connection dropped:', e.message);
        c.on('error', drop);
        let wrote = false, bad = false;
        try { await c.query('BEGIN'); const r = await fn(wrap(async (s, p) => { const r = await c.query(s, p); wrote ||= changes(s, r); return r })); await c.query('COMMIT'); return r }
        catch (e) { await c.query('ROLLBACK').catch(() => { bad = true }); throw e } finally { if (wrote) forget(); c.release(bad); c.off('error', drop) }
      },
    };
  } else {
    if (!memory) mkdirSync(config.dataDir, { recursive: true });
    const lite = memory ? new PGlite() : new PGlite(join(config.dataDir, 'pg'));
    await lite.waitReady;
    const base = wrap((s, p) => told(s, lite.query(s, p as any[]))), kept = remember(base.q, 60_000, 600_000), brief = remember(base.q, 30_000, 30_000);
    forget = () => { kept.clear(); brief.clear() };
    db = {
      ...base, kept, brief,
      exec: async s => { try { await lite.exec(s) } finally { forget() } },
      close: () => lite.close(),
      tx: async fn => { try { return await (lite.transaction(t => fn(wrap((s, p) => t.query(s, p as any[])))) as Promise<any>) } finally { forget() } },
    };
  }
  await db.exec(schema);
  return db;
}

/** Every table a backup holds, in the order that lets them be put back. Sessions and sign-in codes are left out on purpose. */
export const tables = ['users', 'chapters', 'grants', 'bundles', 'questions', 'messages', 'answers', 'events', 'audit', 'emails', 'applications', 'memberships', 'payments', 'guides', 'guide_versions', 'posts', 'complaints', 'media', 'pages', 'consents', 'backup_codes', 'files', 'marks', 'settings', 'pauses', 'openings', 'talks', 'flags', 'alerts', 'parts', 'offers', 'imports', 'old_members', 'incidents', 'costs', 'signins', ...phase3Tables];

export const schema = `
CREATE TABLE IF NOT EXISTS users(id serial PRIMARY KEY, email text UNIQUE, name text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', state text NOT NULL DEFAULT '', district text NOT NULL DEFAULT '', profession text NOT NULL DEFAULT '', languages text[] NOT NULL DEFAULT '{}', about text NOT NULL DEFAULT '', show_name bool NOT NULL DEFAULT false, show_district bool NOT NULL DEFAULT false, news bool NOT NULL DEFAULT false, available bool NOT NULL DEFAULT true, demo_note text NOT NULL DEFAULT '', closed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sessions(hash text PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS codes(id serial PRIMARY KEY, email text NOT NULL, hash text NOT NULL, tries int NOT NULL DEFAULT 0, used bool NOT NULL DEFAULT false, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS chapters(id serial PRIMARY KEY, slug text UNIQUE NOT NULL, name text NOT NULL, level text NOT NULL CHECK(level IN('district','subject','state','national')), state text NOT NULL DEFAULT '', district text NOT NULL DEFAULT '', subject text NOT NULL DEFAULT '', about text NOT NULL DEFAULT '', open bool NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS grants(id serial PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, role text NOT NULL CHECK(role IN('head','expert','reviewer','verifier','office','leader')), chapter_id int REFERENCES chapters, subject text NOT NULL DEFAULT '', granted_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
CREATE TABLE IF NOT EXISTS questions(id serial PRIMARY KEY, ref text UNIQUE NOT NULL, name text NOT NULL, email text NOT NULL, phone text NOT NULL, title text NOT NULL, subject text NOT NULL, state text NOT NULL, district text NOT NULL, language text NOT NULL, urgent bool NOT NULL DEFAULT false, reuse_ok bool NOT NULL DEFAULT false, status text NOT NULL DEFAULT 'new' CHECK(status IN('new','assigned','waiting','review','answered','solved','closed')), chapter_id int NOT NULL REFERENCES chapters, expert_id int REFERENCES users, head_note text NOT NULL DEFAULT '', follow_ups int NOT NULL DEFAULT 0, due_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS messages(id serial PRIMARY KEY, question_id int NOT NULL REFERENCES questions ON DELETE CASCADE, side text NOT NULL CHECK(side IN('visitor','aipc')), kind text NOT NULL, body text NOT NULL, sources text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS answers(id serial PRIMARY KEY, question_id int NOT NULL REFERENCES questions ON DELETE CASCADE, author_id int NOT NULL REFERENCES users, body text NOT NULL DEFAULT '', sources text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','submitted','approved','returned')), reviewer_id int REFERENCES users, review_note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS one_open_answer ON answers(question_id) WHERE status IN('draft','submitted','returned');
CREATE TABLE IF NOT EXISTS events(id serial PRIMARY KEY, question_id int REFERENCES questions ON DELETE CASCADE, actor_id int REFERENCES users, type text NOT NULL, note text NOT NULL DEFAULT '', public bool NOT NULL DEFAULT false, chapter_id int REFERENCES chapters, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS audit(id serial PRIMARY KEY, actor_id int REFERENCES users, action text NOT NULL, target text NOT NULL, reason text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS emails(id serial PRIMARY KEY, to_email text NOT NULL, subject text NOT NULL, body text NOT NULL, link text NOT NULL DEFAULT '', link_label text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS applications(id serial PRIMARY KEY, ref text UNIQUE NOT NULL, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, profession text NOT NULL, experience text NOT NULL, proof text NOT NULL, file_name text NOT NULL, file_key text NOT NULL, file_type text NOT NULL, file_size int NOT NULL, status text NOT NULL DEFAULT 'sent' CHECK(status IN('sent','more','approved','rejected')), note text NOT NULL DEFAULT '', decided_by int REFERENCES users, decided_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS one_open_application ON applications(user_id) WHERE status IN('sent','more','approved');
CREATE TABLE IF NOT EXISTS memberships(id serial PRIMARY KEY, user_id int UNIQUE NOT NULL REFERENCES users ON DELETE CASCADE, number text UNIQUE NOT NULL, plan text NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS payments(id serial PRIMARY KEY, membership_id int NOT NULL REFERENCES memberships ON DELETE CASCADE, part int NOT NULL, amount int NOT NULL, due_at timestamptz NOT NULL, paid_at timestamptz, receipt text, UNIQUE(membership_id, part));
CREATE TABLE IF NOT EXISTS guides(id serial PRIMARY KEY, slug text UNIQUE NOT NULL, title text NOT NULL, subject text NOT NULL, summary text NOT NULL, body text NOT NULL, sources text NOT NULL DEFAULT '', published bool NOT NULL DEFAULT false, from_question int REFERENCES questions ON DELETE SET NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS posts(id serial PRIMARY KEY, kind text NOT NULL CHECK(kind IN('update','event')), title text NOT NULL, body text NOT NULL, place text NOT NULL DEFAULT '', starts_at timestamptz, chapter_id int REFERENCES chapters, published bool NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS complaints(id serial PRIMARY KEY, ref text UNIQUE NOT NULL, name text NOT NULL, email text NOT NULL, about text NOT NULL, body text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK(status IN('open','closed')), reply text NOT NULL DEFAULT '', handled_by int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now());
CREATE SEQUENCE IF NOT EXISTS ref_seq START 143;
ALTER TABLE users ADD COLUMN IF NOT EXISTS photo text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS show_photo bool NOT NULL DEFAULT false;
ALTER TABLE emails ADD COLUMN IF NOT EXISTS read_at timestamptz;
CREATE INDEX IF NOT EXISTS emails_to ON emails(to_email, id);
ALTER TABLE posts ADD COLUMN IF NOT EXISTS sent_at timestamptz;
ALTER TABLE guides ADD COLUMN IF NOT EXISTS reviewed_by text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS reviewed_at timestamptz, ADD COLUMN IF NOT EXISTS review_due timestamptz, ADD COLUMN IF NOT EXISTS told_at timestamptz;
ALTER TABLE grants ADD COLUMN IF NOT EXISTS credential text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS expires_at timestamptz, ADD COLUMN IF NOT EXISTS suspended_at timestamptz, ADD COLUMN IF NOT EXISTS told_at timestamptz;
CREATE TABLE IF NOT EXISTS media(id serial PRIMARY KEY, kind text NOT NULL CHECK(kind IN('photo','video')), title text NOT NULL, caption text NOT NULL DEFAULT '', album text NOT NULL DEFAULT '', taken_on date, photo text NOT NULL DEFAULT '', url text NOT NULL DEFAULT '', published bool NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pages(id serial PRIMARY KEY, slug text NOT NULL, title text NOT NULL, lead text NOT NULL, body text NOT NULL, photo text NOT NULL DEFAULT '', editor_id int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE users ADD COLUMN IF NOT EXISTS interests text[] NOT NULL DEFAULT '{}';
ALTER TABLE guides ADD COLUMN IF NOT EXISTS state text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'English', ADD COLUMN IF NOT EXISTS correction text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS corrected_at timestamptz;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS label text NOT NULL DEFAULT '';
ALTER TABLE emails ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'demo', ADD COLUMN IF NOT EXISTS tries int NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS tried_at timestamptz, ADD COLUMN IF NOT EXISTS sent_at timestamptz;
CREATE INDEX IF NOT EXISTS emails_waiting ON emails(id) WHERE status IN('queued','sending');
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS term int NOT NULL DEFAULT 1;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS term int NOT NULL DEFAULT 1;
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_membership_id_part_key;
CREATE UNIQUE INDEX IF NOT EXISTS payments_once ON payments(membership_id, term, part);
CREATE TABLE IF NOT EXISTS guide_versions(id serial PRIMARY KEY, guide_id int NOT NULL REFERENCES guides ON DELETE CASCADE, title text NOT NULL, summary text NOT NULL, body text NOT NULL, sources text NOT NULL, reviewed_by text NOT NULL DEFAULT '', editor_id int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS consents(id serial PRIMARY KEY, email text NOT NULL, kind text NOT NULL, wording text NOT NULL, ref text NOT NULL DEFAULT '', given_at timestamptz NOT NULL DEFAULT now(), withdrawn_at timestamptz);
CREATE INDEX IF NOT EXISTS consents_email ON consents(email);
CREATE TABLE IF NOT EXISTS backup_codes(id serial PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, hash text NOT NULL, used_at timestamptz);
CREATE TABLE IF NOT EXISTS files(key text PRIMARY KEY, kind text NOT NULL CHECK(kind IN('photo','proof')), type text NOT NULL, data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS marks(key text PRIMARY KEY);
ALTER TABLE grants DROP CONSTRAINT IF EXISTS grants_role_check, ADD CONSTRAINT grants_role_check CHECK(role IN('head','expert','reviewer','verifier','office','leader','support','admin','finance','chairman'));
ALTER TABLE chapters DROP CONSTRAINT IF EXISTS chapters_level_check, ADD CONSTRAINT chapters_level_check CHECK(level IN('mandal','district','subject','state','national')), ADD COLUMN IF NOT EXISTS mandal text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS totp_step int NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS paused_at timestamptz, ADD COLUMN IF NOT EXISTS whatsapp bool NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS report text NOT NULL DEFAULT '';
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN IF NOT EXISTS strong_at timestamptz;
-- When each person signed in. Kept for 180 days, see upkeep().
CREATE TABLE IF NOT EXISTS signins(id serial PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS signins_who ON signins(user_id, at);
CREATE INDEX IF NOT EXISTS audit_who ON audit(actor_id, created_at);
CREATE INDEX IF NOT EXISTS events_who ON events(actor_id, created_at);
CREATE TABLE IF NOT EXISTS settings(key text PRIMARY KEY, value int NOT NULL, by_id int REFERENCES users, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pauses(id serial PRIMARY KEY, state text NOT NULL DEFAULT '', subject text NOT NULL DEFAULT '', message text NOT NULL, by_id int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
-- One private question opened by the support team: who, why, until when, and who looked at that afterwards.
CREATE TABLE IF NOT EXISTS openings(id serial PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, question_id int NOT NULL REFERENCES questions ON DELETE CASCADE, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL, checked_by int REFERENCES users, checked_at timestamptz, check_note text NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS openings_who ON openings(user_id, question_id);
-- Similar questions answered together. Each person still gets a checked answer of their own.
CREATE TABLE IF NOT EXISTS bundles(id serial PRIMARY KEY, name text NOT NULL, subject text NOT NULL, chapter_id int NOT NULL REFERENCES chapters, body text NOT NULL DEFAULT '', sources text NOT NULL DEFAULT '', by_id int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE questions ADD COLUMN IF NOT EXISTS mandal text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS help_at timestamptz, ADD COLUMN IF NOT EXISTS bundle_id int REFERENCES bundles ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS questions_open ON questions(status, due_at);
CREATE INDEX IF NOT EXISTS questions_email ON questions(email);
CREATE INDEX IF NOT EXISTS questions_bundle ON questions(bundle_id) WHERE bundle_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS messages_question ON messages(question_id, id);
CREATE INDEX IF NOT EXISTS events_question ON events(question_id, id);
CREATE INDEX IF NOT EXISTS events_new ON events(created_at);
-- A guide change waits here until a second person approves it. The published text stays as it is.
ALTER TABLE guides ADD COLUMN IF NOT EXISTS waiting jsonb, ADD COLUMN IF NOT EXISTS waiting_by int REFERENCES users, ADD COLUMN IF NOT EXISTS waiting_at timestamptz, ADD COLUMN IF NOT EXISTS waiting_note text NOT NULL DEFAULT '';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS appeal_of int REFERENCES applications ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS appeal text NOT NULL DEFAULT '';
-- Member discussions. A reply has a parent, a topic does not.
CREATE TABLE IF NOT EXISTS talks(id serial PRIMARY KEY, parent_id int REFERENCES talks ON DELETE CASCADE, title text NOT NULL DEFAULT '', subject text NOT NULL DEFAULT '', author_id int NOT NULL REFERENCES users ON DELETE CASCADE, body text NOT NULL, hidden_by int REFERENCES users, hidden_at timestamptz, hidden_why text NOT NULL DEFAULT '', appeal text NOT NULL DEFAULT '', appealed_at timestamptz, appeal_by int REFERENCES users, appeal_note text NOT NULL DEFAULT '', closed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS talks_parent ON talks(parent_id, id);
CREATE TABLE IF NOT EXISTS flags(id serial PRIMARY KEY, talk_id int NOT NULL REFERENCES talks ON DELETE CASCADE, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), closed_by int REFERENCES users, closed_at timestamptz, UNIQUE(talk_id, user_id));
-- Short WhatsApp notices. They never hold private details.
CREATE TABLE IF NOT EXISTS alerts(id serial PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, body text NOT NULL, status text NOT NULL DEFAULT 'demo', created_at timestamptz NOT NULL DEFAULT now());
-- One expert leads a question. Others can add the part they know. Only the lead writes to the visitor.
CREATE TABLE IF NOT EXISTS parts(id serial PRIMARY KEY, question_id int NOT NULL REFERENCES questions ON DELETE CASCADE, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, by_id int REFERENCES users, ask text NOT NULL, body text NOT NULL DEFAULT '', sources text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'asked' CHECK(status IN('asked','sent','declined','closed')), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(question_id, user_id));
CREATE INDEX IF NOT EXISTS parts_who ON parts(user_id, status);
-- What members offer: time, a guide or an activity. The office team reads each one.
CREATE TABLE IF NOT EXISTS offers(id serial PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, kind text NOT NULL CHECK(kind IN('time','guide','activity')), title text NOT NULL, subject text NOT NULL, body text NOT NULL, sources text NOT NULL DEFAULT '', hours int NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'sent' CHECK(status IN('sent','accepted','refused','withdrawn')), note text NOT NULL DEFAULT '', link text NOT NULL DEFAULT '', by_id int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz);
CREATE INDEX IF NOT EXISTS offers_who ON offers(user_id);
ALTER TABLE posts ADD COLUMN IF NOT EXISTS profession text NOT NULL DEFAULT '';
-- A guide in another language points to the one it came from.
ALTER TABLE guides ADD COLUMN IF NOT EXISTS version_of int;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS scanned bool NOT NULL DEFAULT false;
-- The member list from before this website. A person confirms their own line after signing in.
CREATE TABLE IF NOT EXISTS imports(id serial PRIMARY KEY, name text NOT NULL, by_id int REFERENCES users, bad jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now(), added_at timestamptz);
CREATE TABLE IF NOT EXISTS old_members(id serial PRIMARY KEY, import_id int NOT NULL REFERENCES imports ON DELETE CASCADE, email text UNIQUE NOT NULL, number text UNIQUE NOT NULL, name text NOT NULL, phone text NOT NULL DEFAULT '', state text NOT NULL DEFAULT '', district text NOT NULL DEFAULT '', profession text NOT NULL DEFAULT '', starts_on date NOT NULL, ends_on date NOT NULL, claimed_at timestamptz);
-- Alerts about the site itself. One open alert for each thing we check.
CREATE TABLE IF NOT EXISTS incidents(id serial PRIMARY KEY, key text NOT NULL, name text NOT NULL, note text NOT NULL, started_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_incident ON incidents(key) WHERE ended_at IS NULL;
CREATE TABLE IF NOT EXISTS costs(id serial PRIMARY KEY, month text NOT NULL, kind text NOT NULL, rupees int NOT NULL, note text NOT NULL DEFAULT '', by_id int REFERENCES users, updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(month, kind));
${phase3Schema}
-- Roles that count right now. Everything that checks a role reads this, never the table.
CREATE OR REPLACE VIEW live_grants AS SELECT id,user_id,role,chapter_id,subject,granted_at,ended_at,expires_at FROM grants WHERE ended_at IS NULL AND suspended_at IS NULL AND (expires_at IS NULL OR expires_at>now());
`;
