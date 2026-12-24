import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import type { Db } from './db.ts';
import { config } from './config.ts';
import { same } from './auth.ts';

/** The second sign-in step for admins: the 6 numbers that change every 30 seconds in an authenticator app (RFC 6238). */
const key = createHash('sha256').update('second-step:' + config.secret).digest(), abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => Array.from(randomBytes(32), b => abc[b & 31]).join('');
const bytes = (s: string) => { let v = 0, n = 0; const out: number[] = []; for (const ch of s) { v = (v << 5 | abc.indexOf(ch)) & 0xffff; n += 5; if (n >= 8) { n -= 8; out.push(v >> n & 255) } } return Buffer.from(out) };
export function codeAt(secret: string, step: number) {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(step));
  const d = createHmac('sha1', bytes(secret)).update(b).digest(), o = d[19] & 15;
  return String((d.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
export const stepNow = () => Math.floor(Date.now() / 30_000);
/** The step this code belongs to, or 0. One step early or late is fine, as phone clocks drift. */
export const matches = (secret: string, code: string) => [0, -1, 1].map(d => stepNow() + d).find(s => same(codeAt(secret, s), code)) ?? 0;

/** Kept locked in the database, so a copy of the database alone cannot make codes. */
export function lock(s: string) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv), d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64url') }
export function unlock(s: string) { try { const b = Buffer.from(s, 'base64url'), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8') } catch { return '' } }

/** Each code works once. */
export async function checkSecond(db: Db, userId: number, code: string) {
  const u = await db.one(`SELECT totp FROM users WHERE id=$1`, [userId]), secret = u?.totp && unlock(u.totp), step = secret ? matches(secret, code) : 0;
  return !!step && !!await db.one(`UPDATE users SET totp_step=$2 WHERE id=$1 AND totp_step<$2 RETURNING id`, [userId, step]);
}
