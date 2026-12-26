import type { Db, Q, Row } from './db.ts';
import { config } from './config.ts';

/** True when a real mail server is set up in .env. The site refuses to leave demo mode without it. */
export const liveEmailReady = !!(config.smtpUrl && config.emailFrom);

/** The page a saved email points to. The site's address can change, so only the part after it counts. */
export const pageOf = (link: string) => { try { const u = new URL(link); return '/' + (u.pathname + u.search + u.hash).replace(/^\/+/, '') } catch { return '' } };

/** The one place emails leave from. They are saved first, so a slow mail server never loses one or keeps a visitor waiting. */
export async function sendEmail(db: Q, to: string, subject: string, body: string, path = '', label = 'Open') {
  if (!to) return;
  // People who asked for it also get a WhatsApp notice. It never says what the news is about.
  await db.q(`WITH w AS (INSERT INTO alerts(user_id,body,status) SELECT id,'You have a new message from AIPC. Sign in to read it.',CASE WHEN $6='demo' THEN 'demo' ELSE 'waiting' END FROM users WHERE email=$1 AND whatsapp AND $2 NOT LIKE 'Your sign-in code%' RETURNING id)
    INSERT INTO emails(to_email,subject,body,link,link_label,status) VALUES($1,$2,$3,$4,$5,$6)`, [to, subject, body, path ? config.baseUrl + path : '', path ? label : '', config.demo ? 'demo' : 'queued']);
}

type Send = (m: Row) => Promise<unknown>;
let mailer: Send | null = null;
export async function smtp(m: Row) {
  if (!mailer) {
    const { createTransport } = await import('nodemailer');
    const t = createTransport({ url: config.smtpUrl, connectionTimeout: 15_000, socketTimeout: 30_000 } as any, { from: config.emailFrom });
    mailer = x => t.sendMail({ to: x.to_email, subject: x.subject, text: `${x.body}${x.link ? `\n\n${x.link_label}: ${x.link}` : ''}\n\nAll India Professionals’ Congress`, headers: { 'Auto-Submitted': 'auto-generated' } });
  }
  return mailer(m);
}

const isCode = `subject LIKE 'Your sign-in code%'`;
/** Sends what is waiting. Sign-in codes go first. A failed email is tried five times, further apart each time. */
export async function deliver(db: Db, send: Send = smtp) {
  await db.q(`UPDATE emails SET status='queued' WHERE status='sending' AND tried_at<now()-interval '5 minutes'`);
  // A late code is useless, so it is dropped once it has expired.
  await db.q(`UPDATE emails SET status='failed', subject='Your sign-in code', body='' WHERE status='queued' AND ${isCode} AND created_at<now()-interval '10 minutes'`);
  const l = await db.q(`UPDATE emails SET status='sending', tries=tries+1, tried_at=now() WHERE id IN(SELECT id FROM emails WHERE status='queued' AND (tries=0 OR tried_at<now()-make_interval(mins=>CASE WHEN ${isCode} THEN 0 ELSE tries*tries END)) ORDER BY ${isCode} DESC, id LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING *`);
  for (const m of l) {
    try {
      await send(m);
      // A used code must not stay readable in the database.
      await db.q(`UPDATE emails SET status='sent', sent_at=now(), subject=CASE WHEN ${isCode} THEN 'Your sign-in code' ELSE subject END, body=CASE WHEN ${isCode} THEN '' ELSE body END WHERE id=$1`, [m.id]);
    } catch (e: any) {
      console.error('Email', m.id, 'was not sent:', e.code ?? e.name);
      await db.q(`UPDATE emails SET status=CASE WHEN tries>=5 THEN 'failed' ELSE 'queued' END WHERE id=$1`, [m.id]);
    }
  }
  return l.length;
}
