import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import type { Db, Q } from './db.ts';
import { config } from './config.ts';

/** Photos and proof documents live in the private database, so they move and back up with everything else. */
export async function putFile(db: Q, kind: 'photo' | 'proof', type: string, data: Buffer) {
  const key = randomBytes(16).toString('hex');
  await db.q(`INSERT INTO files(key,kind,type,data) VALUES($1,$2,$3,$4)`, [key, kind, type, data]);
  return key;
}
export async function getFile(db: Q, kind: 'photo' | 'proof', key = ''): Promise<{ type: string; data: Buffer } | null> {
  const f = key && await db.one(`SELECT type,data FROM files WHERE key=$1 AND kind=$2`, [key, kind]);
  return f ? { type: f.type, data: Buffer.from(f.data) } : null;
}
export const dropFile = async (db: Q, key?: string) => { if (key) await db.q(`DELETE FROM files WHERE key=$1`, [key]) };

/** Brings in files that an earlier version kept on this computer. Only those this database points to. */
export async function moveOldFiles(db: Db) {
  const want = await db.q(`SELECT key,kind,type FROM (SELECT photo key,'photo' kind,'image/webp' type FROM users UNION SELECT photo,'photo','image/webp' FROM media UNION SELECT photo,'photo','image/webp' FROM pages UNION SELECT file_key,'proof',file_type FROM applications WHERE status IN('sent','more')) x WHERE key<>'' AND NOT EXISTS(SELECT 1 FROM files f WHERE f.key=x.key)`);
  let n = 0;
  for (const w of want) {
    const p = join(config.dataDir, w.kind === 'photo' ? 'photos' : 'private', /^[a-f0-9]{32}$/.test(w.key) ? w.key : 'none');
    if (!existsSync(p)) continue;
    await db.q(`INSERT INTO files(key,kind,type,data) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [w.key, w.kind, w.type, await readFile(p)]);
    await rm(p, { force: true }); n++;
  }
  return n;
}
