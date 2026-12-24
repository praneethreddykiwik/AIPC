import type { Db, Q, Row } from './db.ts';
import { config, rules } from './config.ts';
import { ping, scannerReady } from './scan.ts';
import { sendEmail } from './email.ts';

/** Mistakes on this server in the last hour. The words are never kept, only the time. */
let slips: number[] = [];
export const slip = () => { slips.push(Date.now()); if (slips.length > 500) slips = slips.slice(-500) };
export const clearSlips = () => { slips = [] };

export const costKinds = ['Hosting', 'Database', 'Email', 'SMS and WhatsApp', 'AI service', 'Other'];
export const thisMonth = `to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM')`;

export type Check = { key: string; name: string; bad: boolean; note: string; off?: boolean };
/** Everything we look at once a minute. A note never holds a name, an address or what someone wrote. */
export async function checks(db: Q): Promise<Check[]> {
  const [x, scanner] = await Promise.all([db.one(`SELECT (SELECT count(*)::int FROM emails WHERE status='failed' AND created_at>now()-interval '1 day') failed, (SELECT count(*)::int FROM emails WHERE status IN('queued','sending') AND created_at<now()-interval '15 minutes') stuck,
    (SELECT count(*)::int FROM questions WHERE status IN('new','assigned','review') AND due_at<now()) late, (SELECT coalesce(sum(rupees),0)::int FROM costs WHERE month=${thisMonth}) spent`), scannerReady() ? ping() : null]);
  const { failed, stuck, late, spent } = x!, hour = slips.filter(t => t > Date.now() - 36e5).length;
  return [
    { key: 'errors', name: 'Page errors', bad: hour >= 5, note: `${hour} in the last hour` },
    { key: 'failed', name: 'Failed emails', bad: failed >= 3, note: `${failed} in the last day` },
    { key: 'stuck', name: 'Emails waiting too long', bad: stuck > 0, note: `${stuck} for more than 15 minutes` },
    { key: 'late', name: 'Late questions', bad: late >= 5, note: `${late} past the time limit` },
    { key: 'scanner', name: 'Virus scanner', bad: scanner === false, off: scanner === null, note: scanner === null ? 'Not connected. Simple file checks are on.' : scanner ? 'Working' : 'Does not reply. New documents are refused.' },
    { key: 'budget', name: 'Monthly budget', bad: rules.budget > 0 && spent > rules.budget, note: rules.budget ? `₹${spent.toLocaleString('en-IN')} of ₹${rules.budget.toLocaleString('en-IN')} this month` : 'No limit set' },
  ];
}

type Post = (url: string, text: string) => Promise<unknown>;
const post: Post = async (url, text) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(10_000), redirect: 'error' }); if (!r.ok) throw new Error('Alert address answered ' + r.status) };
/** Tells every admin once when something goes wrong, and closes the alert when it is fine again. */
export async function watch(db: Db, tell: Post = post) {
  for (const k of await checks(db)) {
    if (!k.bad) { await db.q(`UPDATE incidents SET ended_at=now() WHERE key=$1 AND ended_at IS NULL`, [k.key]); continue }
    const fresh = await db.tx(async t => {
      if (!await t.one(`INSERT INTO incidents(key,name,note) VALUES($1,$2,$3) ON CONFLICT(key) WHERE ended_at IS NULL DO NOTHING RETURNING id`, [k.key, k.name, k.note])) return false;
      for (const a of await t.q(`SELECT DISTINCT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='admin' AND u.email IS NOT NULL`)) await sendEmail(t, a.email, `The website needs attention: ${k.name}`, k.note, '/admin/health', 'Open site health');
      return true;
    });
    // Email may be the thing that is broken, so a second way out helps.
    if (fresh && config.alertUrl) await tell(config.alertUrl, `AIPC website needs attention. ${k.name}: ${k.note}`).catch((e: any) => console.error('Alert was not sent:', e.message));
  }
}
export const incidents = (db: Q): Promise<Row[]> => db.q(`SELECT * FROM incidents ORDER BY ended_at IS NOT NULL, id DESC LIMIT 30`);
