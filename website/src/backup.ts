import { createReadStream, createWriteStream, mkdirSync } from 'node:fs';
import { createGzip, createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { finished } from 'node:stream/promises';
import { dirname, join } from 'node:path';
import { config } from './config.ts';
import { openDb, tables, type Db } from './db.ts';

/** Writes every record and file to one compressed file. Sign-in sessions and codes are left out. */
export async function backup(db: Db, path: string) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const out = createGzip(), file = out.pipe(createWriteStream(path, { mode: 0o600, flags: 'wx' })), count: Record<string, number> = {};
  const put = async (o: unknown) => { if (!out.write(JSON.stringify(o) + '\n')) await once(out, 'drain') };
  await db.tx(async t => {
    // One moment in time, even while people use the site.
    await t.q(`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
    await put({ aipc: 1, made: new Date().toISOString(), ref: Number((await t.one(`SELECT last_value n FROM ref_seq`))!.n) });
    for (const name of tables) {
      count[name] = 0;
      if (name === 'files') { for (const { key } of await t.q(`SELECT key FROM files`)) { await put({ t: name, r: (await t.one(`SELECT row_to_json(x)::text j FROM files x WHERE key=$1`, [key]))!.j }); count[name]++ } }
      // Oldest first, so a reply never comes back before the topic it belongs to.
      else for (const { j } of await t.q(`SELECT row_to_json(x)::text j FROM ${name} x ORDER BY (row_to_json(x)->>'id')::int NULLS LAST`)) { await put({ t: name, r: j }); count[name]++ }
    }
  });
  await put({ end: count }); out.end(); await finished(file);
  return count;
}

/** Puts a backup into an empty database. It never writes over existing records. */
export async function restore(db: Db, path: string) {
  if (await db.one(`SELECT 1 FROM users LIMIT 1`) || await db.one(`SELECT 1 FROM chapters LIMIT 1`)) throw new Error('This database already has records. Restore into an empty one, for example with a new DATABASE_SCHEMA.');
  const count: Record<string, number> = {}; let ref = 0, end: Record<string, number> | null = null;
  await db.tx(async t => {
    for await (const line of createInterface({ input: createReadStream(path).pipe(createGunzip()), crlfDelay: Infinity })) {
      const o = JSON.parse(line);
      if (o.aipc) { ref = o.ref; continue }
      if (o.end) { end = o.end; continue }
      if (!tables.includes(o.t)) throw new Error('This backup holds a table that this version does not know.');
      const cols = Object.keys(JSON.parse(o.r)).filter(k => /^[a-z_]+$/.test(k)).join(',');
      await t.q(`INSERT INTO ${o.t}(${cols}) SELECT ${cols} FROM json_populate_record(NULL::${o.t}, $1::json)`, [o.r]);
      count[o.t] = (count[o.t] ?? 0) + 1;
    }
    if (!end) throw new Error('This backup is not complete.');
    for (const [k, n] of Object.entries(end as Record<string, number>)) if ((count[k] ?? 0) !== n) throw new Error(`The backup says ${n} rows for ${k}, but ${count[k] ?? 0} were found.`);
    for (const { t: name } of await t.q(`SELECT table_name t FROM information_schema.columns WHERE table_schema=current_schema() AND column_name='id' AND column_default LIKE 'nextval%'`)) await t.q(`SELECT setval(pg_get_serial_sequence($1,'id'), greatest((SELECT max(id) FROM ${name}),1))`, [name]);
    await t.q(`SELECT setval('ref_seq',$1)`, [ref]);
  });
  return count;
}

if (import.meta.main) {
  const [what, path] = process.argv.slice(2), db = await openDb();
  try {
    if (what === 'restore') { if (!path) throw new Error('Say which file: npm run restore -- backups/file.gz'); console.log('Restored:', await restore(db, path)) }
    else { const f = path || join(process.env.BACKUP_DIR || join(config.root, 'backups'), `aipc-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl.gz`); console.log('Saved:', await backup(db, f)); console.log(`Backup: ${f}\nIt holds private details. Keep it somewhere locked and encrypted.`) }
  } catch (e: any) { console.error(e.message); process.exitCode = 1 } finally { await db.close() }
}
