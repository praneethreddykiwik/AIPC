import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Db, Q, Row } from './db.ts';
import { config, rules } from './config.ts';
import { sendEmail } from './email.ts';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const sign = (s: string) => createHmac('sha256', config.secret).update(s).digest('base64url').slice(0, 32);
export const same = (a: string, b: string) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return timingSafeEqual(x, y) };
/** The private link for one question. It opens that question only. */
export const questionKey = (ref: string) => `${ref}.${sign('question:' + ref)}`;
export const checkQuestionKey = (key: string) => { const ref = key.split('.')[0]; return same(key, questionKey(ref)) ? ref : null };

export type User = Row & { grants: Row[] };
export const has = (u: User | null, role: string) => !!u?.grants.some(g => g.role === role);
export const headOf = (u: User): number[] => u.grants.filter(g => g.role === 'head').map(g => g.chapter_id);

export async function sendCode(db: Db, email: string): Promise<'sent' | 'wait'> {
  const last = await db.one(`SELECT created_at FROM codes WHERE email=$1 ORDER BY id DESC LIMIT 1`, [email]);
  if (last && Date.now() - +new Date(last.created_at) < rules.codeResendSeconds * 1000) return 'wait';
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  await db.tx(async t => {
    await t.q(`UPDATE codes SET used=true WHERE email=$1`, [email]);
    await t.q(`INSERT INTO codes(email,hash,expires_at) VALUES($1,$2,now()+make_interval(mins=>$3))`, [email, sign(`code:${email}:${code}`), rules.codeMinutes]);
    await sendEmail(t, email, `Your sign-in code is ${code}`, `Use this code to sign in to AIPC: ${code}\n\nIt works for ${rules.codeMinutes} minutes. AIPC will never call and ask for this code. Do not share it with anyone.`);
  });
  return 'sent';
}

export async function useCode(db: Db, email: string, code: string): Promise<number | null> {
  // Counting the try first means parallel guesses cannot get past the limit.
  const row = await db.one(`UPDATE codes SET tries=tries+1 WHERE id=(SELECT id FROM codes WHERE email=$1 ORDER BY id DESC LIMIT 1) AND NOT used AND expires_at>now() AND tries<$2 RETURNING *`, [email, rules.codeAttempts]);
  if (!row || !same(row.hash, sign(`code:${email}:${code}`))) return null;
  const ok = await db.one(`UPDATE codes SET used=true WHERE id=$1 AND NOT used RETURNING id`, [row.id]);
  if (!ok) return null;
  const u = await db.one(`INSERT INTO users(email) VALUES($1) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id`, [email]);
  await db.q(`UPDATE users u SET name=q.name, phone=q.phone, state=q.state, district=q.district FROM (SELECT * FROM questions WHERE email=$2 ORDER BY id DESC LIMIT 1) q WHERE u.id=$1 AND u.name=''`, [u!.id, email]);
  return u!.id;
}

export async function startSession(db: Q, userId: number) {
  const token = randomBytes(32).toString('base64url');
  await db.q(`DELETE FROM sessions WHERE expires_at<now()`);
  await db.q(`INSERT INTO sessions(hash,user_id,expires_at) VALUES($1,$2,now()+make_interval(days=>$3))`, [sha(token), userId, rules.sessionDays]);
  return token;
}
export const strengthen = (db: Q, token: string) => db.q(`UPDATE sessions SET strong_at=now() WHERE hash=$1`, [sha(token)]);
export const endSession = (db: Q, token: string) => db.q(`DELETE FROM sessions WHERE hash=$1`, [sha(token)]);

/** Roles are read on every request, so removing a role works at once. */
export async function loadUser(db: Q, token?: string): Promise<User | null> {
  if (!token) return null;
  const u = await db.one(`SELECT u.*, s.strong_at>now()-interval '12 hours' strong, (SELECT count(*)::int FROM emails e WHERE e.to_email=u.email AND read_at IS NULL AND subject NOT LIKE 'Your sign-in code%') unread,
    COALESCE((SELECT json_agg(to_jsonb(g) || jsonb_build_object('chapter', c.name) ORDER BY g.id) FROM live_grants g LEFT JOIN chapters c ON c.id=g.chapter_id WHERE g.user_id=u.id), '[]') grants
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=$1 AND s.expires_at>now() AND u.closed_at IS NULL AND u.paused_at IS NULL`, [sha(token)]);
  if (!u) return null;
  // The locked secret never travels further than this.
  u.second = !!u.totp; delete u.totp; delete u.totp_step;
  return u as User;
}
