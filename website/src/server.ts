import { config } from './config.ts';
import { openDb } from './db.ts';
import { seed, more } from './seed.ts';
import { activity } from './seed-activity.ts';
import { build } from './app.ts';
import { escalate, upkeep } from './questions.ts';
import { loadSettings } from './settings.ts';
import { sendReports } from './reports.ts';
import { deliver, liveEmailReady } from './email.ts';
import { remindEvents } from './pages/civic.ts';
import { slip, watch } from './watch.ts';
import { moveOldFiles } from './files.ts';

const stop = (why: string): never => { console.error(why); process.exit(1) };
if (!config.demo && !liveEmailReady) stop('Demo mode is off, but no real email service is set up. Add SMTP_URL and EMAIL_FROM to .env.');
if (!config.demo && !config.secure) stop('Demo mode is off, so BASE_URL must start with https://');
const db = await openDb();
if (config.demo) {
  if (await seed(db)) console.log('Sample people, guides and questions added.');
  await more(db);
  await activity(db);
} else {
  // Sample people can be signed in by anyone in demo mode, so they must never reach the real site.
  if (await db.one(`SELECT 1 FROM users WHERE demo_note<>'' LIMIT 1`)) stop('This database holds demo people. Use a new DATABASE_SCHEMA, such as aipc_live, for the real site.');
  await db.q(`INSERT INTO chapters(slug,name,level,about) SELECT 'national','National','national','Looks after places where a local team has not started yet.' WHERE NOT EXISTS(SELECT 1 FROM chapters)`);
}
await moveOldFiles(db);
await loadSettings(db);
const app = await build(db, { log: true });
await app.listen({ port: config.port, host: config.host });
console.log(`AIPC website: ${config.baseUrl}`);
// Opens the main pages once, so the first visitor does not wait for the database.
for (const url of ['/', '/help', '/chapters', '/leaders', '/updates', '/about', '/gallery']) app.inject(url).catch(() => {});

/** Runs a job again and again, but never twice at the same time. */
const every = (ms: number, name: string, fn: () => Promise<unknown>) => { let busy = false; const go = async () => { if (busy) return; busy = true; try { await fn() } catch (e) { slip(); console.error(name, 'failed', e) } finally { busy = false } }; go(); return setInterval(go, ms) };
const timers = [every(60_000, 'Reminder job', async () => { await loadSettings(db); await upkeep(db); await escalate(db); await sendReports(db); await remindEvents(db) }), every(60_000, 'Health job', () => watch(db))];
if (!config.demo) timers.push(every(3_000, 'Email job', () => deliver(db)));
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, async () => { timers.forEach(clearInterval); await app.close(); await db.close(); process.exit(0) });
