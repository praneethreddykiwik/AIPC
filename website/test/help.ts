import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Each test file gets its own empty site and database, so the files can run at the same time. */
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'aipc-test-')); process.env.DEMO = 'on'; process.env.DATABASE_URL = ''; process.env.GROQ_API_KEY = '';
export const { openDb, connection } = await import('../src/db.ts'), { seed } = await import('../src/seed.ts'), { build } = await import('../src/app.ts'), { escalate, upkeep } = await import('../src/questions.ts');
export const sharp = (await import('sharp')).default;
export let db: any, app: any;
// Most tests send many questions as one person. The limit for non-members has its own test in support.test.ts.
(await import('../src/config.ts')).rules.questionsFree = 0;
before(async () => { db = await openDb(process.env.TEST_DATABASE_URL || '', true); await seed(db); app = await build(db, { limit: false }) });
after(async () => { await app.close(); await db.close(); rmSync(process.env.DATA_DIR!, { recursive: true, force: true }) });

/** A tiny browser: keeps cookies and sends forms the way a real one does. */
export class Person {
  jar: Record<string, string> = {};
  async go(method: string, url: string, form?: Record<string, any>, headers: Record<string, string> = {}) {
    const body = form && new URLSearchParams(Object.entries(form).flatMap(([k, v]) => [].concat(v).map(x => [k, String(x)])) as any).toString();
    const r = await app.inject({ method, url, payload: body, headers: { host: 'site.test', cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; '), ...(method === 'POST' ? { origin: 'http://site.test', 'content-type': 'application/x-www-form-urlencoded' } : {}), ...headers } });
    for (const c of r.cookies) if (c.value) this.jar[c.name] = c.value; else delete this.jar[c.name];
    return r;
  }
  get(u: string) { return this.go('GET', u) }
  post(u: string, f: Record<string, any> = {}, h = {}) { return this.go('POST', u, f, h) }
  async send(url: string, f: Record<string, string>, file?: Buffer) {
    const b = 'XBOUND', payload = Buffer.concat([...Object.entries(f).map(([k, v]) => Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)), ...(file ? [Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`), file, Buffer.from('\r\n')] : []), Buffer.from(`--${b}--\r\n`)]);
    return app.inject({ method: 'POST', url, payload, headers: { host: 'site.test', origin: 'http://site.test', cookie: `aipc_s=${this.jar.aipc_s}`, 'content-type': `multipart/form-data; boundary=${b}` } });
  }
  async upload(file: Buffer, extra = {}) {
    const b = 'XBOUND', f = { name: 'Asha R.', profession: 'Software professional', experience: '6 to 10 years', proof: 'work', agree: '1', ...extra };
    const payload = Buffer.concat([...Object.entries(f).map(([k, v]) => Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)), Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="proof.pdf"\r\nContent-Type: application/pdf\r\n\r\n`), file, Buffer.from(`\r\n--${b}--\r\n`)]);
    return app.inject({ method: 'POST', url: '/account/verification', payload, headers: { host: 'site.test', origin: 'http://site.test', cookie: `aipc_s=${this.jar.aipc_s}`, 'content-type': `multipart/form-data; boundary=${b}` } });
  }
}
export const as = async (name: string) => { const p = new Person(), u = await db.one(`SELECT id FROM users WHERE email=$1`, [name + '@demo.test']); await p.post('/role-access/as/' + u.id); return Object.assign(p, { id: u.id }) };
export const soon = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
export const Q = { body: 'My landlord wants me to leave in two days. What are my rights?', subject: 'law', state: 'Telangana', district: 'Hyderabad', name: 'Test Person', email: 'person@demo.test', phone: '98765 43210', language: 'English', agree: '1' };
export const good = 'Read your agreement first. It should say how much notice each side must give before moving out.';
export const send = async (p = new Person(), over = {}) => { const r = await p.post('/ask', { ...Q, ...over }); assert.equal(r.statusCode, 303, r.body.match(/role="alert">([^<]*)/)?.[1]); return { p, ref: r.headers.location.match(/DEMO-\d+/)[0] } };
export const status = async (ref: string) => (await db.one(`SELECT status FROM questions WHERE ref=$1`, [ref])).status;
export const answered = async (over = {}) => {
  const s = await send(undefined, over), priya = await as('priya'), arjun = await as('arjun'), farhan = await as('farhan');
  assert.equal((await priya.post(`/team/inbox/${s.ref}/delegate`, { expert: arjun.id })).statusCode, 303);
  assert.equal((await arjun.post(`/team/answers/${s.ref}`, { body: good, sources: 'NALSA https://nalsa.gov.in', p: ['1', '2'], do: 'send' })).statusCode, 303);
  assert.equal((await farhan.post(`/team/review/${s.ref}`, { ck: ['0', '1', '2', '3', '4', '5'], do: 'approve' })).statusCode, 303);
  return { ...s, priya, arjun, farhan };
};
/** A guide goes live only after a second person approves it. */
export const approve = async (who: Person, title: string) => { const g = await db.one(`SELECT id FROM guides WHERE waiting->>'title'=$1`, [title]); return who.post(`/office/guide/${g.id}/check`, { do: 'approve', ck: ['0', '1', '2'] }) };
