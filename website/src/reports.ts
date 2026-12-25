import type { Db, Q, Row } from './db.ts';
import { config, subjects } from './config.ts';
import { sendEmail } from './email.ts';
import { rights } from './access.ts';

/** Totals only. Never names or question text. */
export async function totals(db: Q, all: boolean, chapters: number[], days: number) {
  const rows = await db.q(`SELECT q.subject, c.name chapter, count(*) FILTER(WHERE q.created_at>now()-make_interval(days=>$1))::int received,
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM messages m WHERE m.question_id=q.id AND m.kind='answer' AND m.created_at>now()-make_interval(days=>$1)))::int answered,
    count(*) FILTER(WHERE status='solved' AND q.updated_at>now()-make_interval(days=>$1))::int solved,
    count(*) FILTER(WHERE status='new')::int unassigned, count(*) FILTER(WHERE status='assigned')::int expert, count(*) FILTER(WHERE status='waiting')::int visitor, count(*) FILTER(WHERE status='review')::int review,
    count(*) FILTER(WHERE status IN('new','assigned','review') AND due_at<now())::int late
    FROM questions q JOIN chapters c ON c.id=q.chapter_id WHERE ($2 OR q.chapter_id=ANY($3::int[])) GROUP BY 1,2 ORDER BY 2,1`, [days, all, chapters]);
  const done = await db.one(`SELECT count(*) FILTER(WHERE type='acknowledged')::int seen, count(*) FILTER(WHERE type='delegated')::int passed FROM events WHERE created_at>now()-make_interval(days=>$1) AND ($2 OR chapter_id=ANY($3::int[]))`, [days, all, chapters]);
  return { rows, done: done!, sum: (k: string) => rows.reduce((n: number, r: Row) => n + r[k], 0) };
}

/** Twelve months or weeks, in India time. The usual time is the middle value, so one very late answer does not hide the rest. */
export async function trend(db: Q, all: boolean, chapters: number[], unit: 'month' | 'week') {
  const at = (c: string) => `date_trunc('${unit}', ${c} AT TIME ZONE 'Asia/Kolkata')`, mine = `($1 OR q.chapter_id=ANY($2::int[]))`;
  const rows = await db.q(`WITH first AS (SELECT q.id, q.created_at asked, min(m.created_at) done FROM questions q JOIN messages m ON m.question_id=q.id AND m.kind='answer' WHERE ${mine} GROUP BY q.id)
    SELECT to_char(d,'YYYY-MM-DD') d, (SELECT count(*)::int FROM questions q WHERE ${mine} AND ${at('q.created_at')}=d) came, (SELECT count(*)::int FROM first f WHERE ${at('f.done')}=d) gone,
      (SELECT count(DISTINCT e.question_id)::int FROM events e JOIN questions q ON q.id=e.question_id WHERE ${mine} AND e.type='solved' AND ${at('e.created_at')}=d) solved,
      (SELECT percentile_cont(0.5) WITHIN GROUP(ORDER BY extract(epoch FROM f.done-f.asked)/3600)::float FROM first f WHERE ${at('f.done')}=d) hours
    FROM generate_series(${at('now()')}-interval '11 ${unit}s', ${at('now()')}, interval '1 ${unit}') d ORDER BY 1`, [all, chapters]);
  return rows.map((r): Row => { const t = new Date(r.d + 'T00:00:00Z'), f = (o: Intl.DateTimeFormatOptions) => t.toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' }); return { ...r, short: unit === 'week' ? f({ day: 'numeric' }) + '/' + f({ month: 'numeric' }) : f({ month: 'short' }), name: unit === 'week' ? f({ day: 'numeric', month: 'long' }) : f({ month: 'long', year: 'numeric' }) } });
}

export const often: Record<string, string> = { daily: 'Every day', weekly: 'Every Monday', monthly: 'On the first of each month' };
const spans: Record<string, [number, string]> = { daily: [1, 'yesterday'], weekly: [7, 'the last 7 days'], monthly: [30, 'the last 30 days'] };
/** Which report is due now, in India, after 8 in the morning. */
export function due(every: string, now = new Date()) {
  const i = new Date(+now + 5.5 * 36e5); if (i.getUTCHours() < 8) return '';
  if ((every === 'weekly' && i.getUTCDay() !== 1) || (every === 'monthly' && i.getUTCDate() !== 1) || !often[every]) return '';
  return `report-${every}-${i.toISOString().slice(0, 10)}`;
}
/** Runs every minute. Each person gets each report once, even with several servers. */
export async function sendReports(db: Db, now = new Date()) {
  let sent = 0;
  for (const u of await db.q(`SELECT u.id,u.email,u.name,u.report,array_agg(DISTINCT g.role) roles,array_remove(array_agg(DISTINCT CASE WHEN g.role='head' THEN g.chapter_id END),NULL) chapters FROM users u JOIN live_grants g ON g.user_id=u.id WHERE u.report<>'' AND u.closed_at IS NULL AND u.paused_at IS NULL GROUP BY u.id`)) {
    const key = due(u.report, now); if (!key || !u.roles.some((r: string) => (rights.reports[2] as readonly string[]).includes(r))) continue;
    await db.tx(async t => {
      if (!await t.one(`INSERT INTO marks VALUES($1) ON CONFLICT DO NOTHING RETURNING key`, [`${key}-${u.id}`])) return;
      const all = u.roles.some((r: string) => ['admin', 'support', 'office', 'leader', 'chairman'].includes(r)), [days, span] = spans[u.report], { rows, sum } = await totals(t, all, u.chapters, days);
      const line = (r: Row) => `- ${r.chapter}, ${subjects[r.subject]}: ${r.received} received, ${r.answered} answered, ${r.unassigned + r.expert + r.visitor + r.review} open, ${r.late} late`;
      await sendEmail(t, u.email, `AIPC report for ${span}`, `Hello ${u.name},\n\nReceived: ${sum('received')}. Answered: ${sum('answered')}. Solved: ${sum('solved')}. Late now: ${sum('late')}.\n\n${rows.filter(r => r.received || r.answered || r.late || r.unassigned).map(line).join('\n') || 'No activity in this time.'}\n\nTotals only. You can change how often this comes on the reports page.${config.demo ? ' Demo numbers.' : ''}`, '/team/reports', 'Open the reports');
      sent++;
    });
  }
  return sent;
}
