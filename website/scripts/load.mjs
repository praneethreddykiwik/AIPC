/**
 * Busy-day test. Starts its own copy of the site with its own empty database, sends many visitors at once, then removes everything.
 * It never touches the database in .env. Run: npm run load
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const port = 4899, base = `http://127.0.0.1:${port}`, data = mkdtempSync(join(tmpdir(), 'aipc-load-')), seconds = Number(process.argv[2] || 8);
const site = spawn(process.execPath, ['src/server.ts'], { cwd: join(import.meta.dirname, '..'), env: { ...process.env, PORT: port, HOST: '127.0.0.1', BASE_URL: base, DEMO: 'on', DATA_DIR: data, DATABASE_URL: '', SMTP_URL: '', CLAMAV: '', ALERT_URL: '', APP_SECRET: '', TRUST_PROXY: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; site.stdout.on('data', d => log += d); site.stderr.on('data', d => log += d);
const nap = ms => new Promise(r => setTimeout(r, ms)), ip = () => `10.${[0, 0, 0].map(() => Math.random() * 250 | 0).join('.')}`;
const call = async (url, o = {}) => { const t = performance.now(); try { const r = await fetch(base + url, { redirect: 'manual', ...o, headers: { 'x-forwarded-for': ip(), ...o.headers } }); await r.arrayBuffer(); return { ms: performance.now() - t, code: r.status, r } } catch { return { ms: performance.now() - t, code: 0 } } };
const send = (url, form, cookie = '') => call(url, { method: 'POST', body: new URLSearchParams(form), headers: { origin: base, cookie } });
async function crowd(name, people, job) {
  const all = [], end = Date.now() + seconds * 1000, from = performance.now();
  await Promise.all(Array.from({ length: people }, async () => { while (Date.now() < end) all.push(await job()) }));
  const t = all.map(x => x.ms).sort((a, b) => a - b), bad = all.filter(x => !x.code || x.code >= 400);
  console.log(`${name.padEnd(28)} ${String(people).padStart(4)} at once  ${String(Math.round(all.length / (performance.now() - from) * 1000)).padStart(5)} a second  half under ${Math.round(t[t.length >> 1])} ms  95% under ${Math.round(t[t.length * .95 | 0])} ms  slowest ${Math.round(t.at(-1))} ms  failed ${bad.length} of ${all.length}${bad.length ? ' ' + JSON.stringify(Object.entries(Object.groupBy(bad, x => x.code)).map(([k, v]) => [k, v.length])) : ''}`);
  return all.length - bad.length;
}
try {
  for (let i = 0; i < 150 && (await call('/health')).code !== 200; i++) await nap(200);
  const pages = ['/', '/help', '/help/your-landlord-will-not-return-your-deposit', '/chapters', '/leaders', '/updates', '/about', '/ask', '/join', '/gallery'], pick = l => l[Math.random() * l.length | 0];
  await crowd('Reading public pages', 100, () => call(pick(pages)));
  await crowd('Reading public pages', 400, () => call(pick(pages)));
  let asked = 0;
  asked = await crowd('Sending a question', 20, () => send('/ask', { body: 'My landlord wants me to leave in two days. What are my rights?', subject: 'law', state: 'Telangana', district: 'Hyderabad', name: 'Load Test', email: `p${Math.random().toString(36).slice(2)}@example.in`, phone: '9876543210', language: 'English', agree: '1' }));
  const demo = await (await fetch(base + '/role-access')).text(), ids = [...demo.matchAll(/\/demo\/as\/(\d+)/g)].map(x => x[1]);
  const jars = await Promise.all(ids.map(async id => (await send('/role-access/as/' + id, {})).r.headers.getSetCookie().map(x => x.split(';')[0]).join('; ')));
  await crowd('Signed-in pages', 50, () => call(pick(['/account', '/account/membership', '/account/questions']), { headers: { cookie: pick(jars) } }));
  // The control room counts what is really in the database.
  const admin = demo.slice(demo.indexOf('Main admin')).match(/\/demo\/as\/(\d+)/)[1], room = await (await fetch(base + '/admin', { headers: { cookie: jars[ids.indexOf(admin)] } })).text(), kept = Number(room.match(/([\d,]+) open questions/)?.[1].replace(/,/g, ''));
  console.log(`Questions sent: ${asked}. Open questions in the database: ${kept}. Errors in the log: ${(log.match(/failed|Error/g) ?? []).length}`);
} finally { const gone = new Promise(r => site.on('exit', r)); site.kill('SIGTERM'); await Promise.race([gone, nap(5000)]); site.kill('SIGKILL'); rmSync(data, { recursive: true, force: true }) }
