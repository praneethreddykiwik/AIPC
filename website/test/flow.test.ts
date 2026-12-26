import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { openDb, connection, escalate, upkeep, sharp, db, app, Person, as, soon, Q, good, send, status, answered, approve } from './help.ts';
// After help.ts, which gives the tests their own settings.
const { scenes } = await import('../src/film.ts');

test('every public page opens, in both languages', async () => {
  const p = new Person();
  for (const lang of ['en', 'te']) {
    await p.post('/language', { to: lang, back: '/' });
    for (const u of ['/', '/help', '/help?q=rent', '/help/starting-a-home-business-in-telangana', '/chapters', '/chapters/hyderabad', '/chapters?state=Goa', '/story', '/respect', '/leaders', '/updates', '/about', '/gallery', '/search', '/search?q=rent', '/credits', '/gallery?album=Jharkhand', '/join', '/ask', '/complaints', '/privacy', '/terms', '/accessibility', '/signin', '/role-access', '/role-access/inbox', '/health', '/api/v1/guides?q=rent', '/api/v1/chapters']) { const r = await p.get(u); assert.equal(r.statusCode, 200, u); assert.doesNotMatch(r.body, /undefined|\[object|NaN/, u) }
  }
  assert.match((await p.get('/')).body, /కాంగ్రెస్ కథ వెనుక ఉన్న నిపుణులు/);
  assert.equal((await p.get('/nothing-here')).statusCode, 404);
});
test('every link on the home page leads to a working page', async () => {
  const p = new Person(), b = (await p.get('/')).body, main = b.slice(b.indexOf('<main'), b.indexOf('<footer'));
  assert.equal(main.match(/<li><a href="\/ask\?subject=/g)!.length, 18, 'the 18 industries');
  for (const u of new Set([...main.matchAll(/(?:src|srcset)="(\/static\/[^"]*)"/g)].flatMap(m => m[1].split(',').map(x => x.trim().split(' ')[0])))) assert.equal((await p.get(u)).statusCode, 200, u);
  for (const u of new Set([...main.matchAll(/href="(\/[^"#]*)"/g)].map(m => m[1]))) assert.equal((await p.get(u)).statusCode, 200, u);
  assert.match((await p.get('/ask?subject=tax')).body, /value="tax" selected/); assert.doesNotMatch((await p.get('/ask?subject=nonsense')).body, /nonsense/);
});
test('the history film has a picture and a story for every scene, and reads well without scripts', async () => {
  const p = new Person(), b = (await p.get('/story')).body, s = b.slice(b.indexOf('id="film"'), b.indexOf('id="after-film"')), at = s.match(/data-at="([\d ]+)"/)![1].split(' ').map(Number), n = +s.match(/data-frames="(\d+)"/)![1];
  assert.equal(at.length, scenes.length); assert.equal(s.match(/class="fcap"/g)!.length, scenes.length); assert.ok(at.every((x, i) => x < n && (!i || x > at[i - 1])), 'scenes are in order');
  assert.ok(scenes.every((x, i) => !i || x[3] > scenes[i - 1][3]), 'times are in order');
  for (let i = 0; i < n; i++) for (const d of i % 2 ? 'f' : 'fs') assert.ok(existsSync(`public/film/${d}/${i}.webp`), `${d}/${i}`);
  assert.ok(at.every(i => i % 2 === 0), 'phones get every second picture, so each scene needs an even one');
  assert.equal((await p.get(`/static/film/f/${n - 1}.webp`)).statusCode, 200); assert.match(s, /<canvas[^>]* hidden/); assert.match(s, /class="wrap frail" hidden/, 'no dead buttons without scripts');
});
test('the first screen tells the story in 15 parts and ends with the chairman, in two styles, and reads well without scripts', async () => {
  const p = new Person(), get = async (u: string) => { const b = (await p.get(u)).body; return b.slice(b.indexOf('<section class="walk'), b.indexOf('<div id="after-walk"')) };
  for (const u of ['/', '/?look=side']) {
    const s = await get(u); assert.equal(s.includes('class="walk wside"'), u !== '/'); assert.equal(s.match(/class="wcap"/g)!.length, 16); assert.equal(s.match(/data-hold="([\d ]+)"/)![1].split(' ').length, 16); assert.match(s.slice(s.indexOf('wlead')), /If not now, then never[\s\S]*Madhu Goud Yaskhi/, 'the chairman closes the story');
    for (const n of ['Sonia Gandhi', 'Rahul Gandhi', 'Priyanka Gandhi Vadra']) assert.ok(s.includes(`<h2>${n}</h2>`), n + ' has a main part');
    for (const [, src] of s.matchAll(/<img src="([^"]+)"/g)) assert.equal((await p.get(src)).statusCode, 200, src);
    assert.match(s, /class="wrail" hidden/, 'no dead buttons without scripts'); assert.match(s, /Shashi Tharoor/);
  }
  assert.match((await p.get('/')).body, /<div id="after-walk"[^>]*><\/div><section class="chair"/, 'the chairman follows the timeline');
  const home = (await p.get('/')).body, team = (await p.get('/leaders')).body;
  for (const b of [home, team, (await p.get('/story')).body]) assert.equal(b.match(/<h1/g)!.length, 1);
  assert.match(home, /How we guide you/); assert.doesNotMatch(home, /Your chapter gets it/); assert.doesNotMatch(team, /class="opening/); assert.match(team, /Madhu Goud Yaskhi[\s\S]*Shashi Tharoor/); assert.match((await p.get('/about')).body, /class="relief"[\s\S]*relief\/gandhi[\s\S]*class="hist"[\s\S]*1885[\s\S]*Tamil Nadu Annual Summit/);
  await p.post('/language', { to: 'te', back: '/' }); assert.doesNotMatch((await get('/')).replace(/<svg[\s\S]*?<\/svg>|<[^>]+>/g, ' '), /[A-Za-z]{3}/, 'every word of the story has Telugu');
});
test('the logo opens the home page only, and never blocks a page without scripts', async () => {
  const p = new Person(), home = (await p.get('/')).body, css = (await p.get('/static/site.css')).body;
  assert.match(home, /<script src="[^"]*open\.js[^"]*" data-logo="[^"]*logo\.svg/); assert.match(home, /class="splash" aria-hidden="true"/); assert.match(css, /\.splash\{display:none\}/);
  for (const u of ['/leaders', '/ask', '/help']) assert.doesNotMatch((await p.get(u)).body, /open\.js|class="splash"/, u);
});
test('About us shows Congress meetings in order and ends with AIPC', async () => {
  const p = new Person(), b = (await p.get('/')).body, s = b.slice(b.indexOf('class="flow"'), b.indexOf('</section>', b.indexOf('class="flow"'))), y = [...s.matchAll(/<figcaption><b>([^<]+)</g)].map(m => m[1]);
  assert.deepEqual(y, [...y.slice(0, -1)].sort().concat('Today')); assert.match(s, /class="last"[\s\S]*Professionals/); assert.match(s, /class="flc" hidden/, 'no dead buttons without scripts');
  for (const [, src] of s.matchAll(/<img src="([^"]+)"/g)) assert.equal((await p.get(src)).statusCode, 200, src);
});
test('a question goes from ask to solved', async () => {
  const { p, ref } = await answered();
  const page = (await p.get('/questions/' + ref)).body;
  assert.match(page, /Read your agreement first/); assert.match(page, /Did this guidance help you/);
  const mail = await db.q(`SELECT * FROM emails WHERE to_email='person@demo.test' AND subject LIKE $1 ORDER BY id`, [`%${ref}%`]);
  assert.deepEqual(mail.map((m: any) => m.subject.split(' (')[0]), ['We received your question', `A professional is working on ${ref}`, 'Your answer is ready']);
  const other = new Person(), link = new URL(mail.at(-1).link).pathname;
  assert.equal((await other.get('/questions/' + ref)).statusCode, 404, 'strangers cannot read it');
  assert.equal((await other.get(link.slice(0, -1) + (link.endsWith('A') ? 'B' : 'A'))).statusCode, 404, 'a changed link fails');
  assert.equal((await other.get(link)).statusCode, 303); assert.equal((await other.get('/questions/' + ref)).statusCode, 200, 'the emailed link works');
  await p.post(`/questions/${ref}/solved`); assert.equal(await status(ref), 'solved');
});
test('the free follow-up works once and keeps the history', async () => {
  const { p, ref } = await answered();
  assert.equal((await p.post(`/questions/${ref}/more`, { body: 'What if there is no agreement?' })).statusCode, 303);
  assert.equal(await status(ref), 'new');
  const priya = await as('priya'), arjun = await as('arjun'), farhan = await as('farhan');
  assert.match((await priya.get('/team/inbox/' + ref)).body, /Read your agreement first/);
  await priya.post(`/team/inbox/${ref}/delegate`, { expert: arjun.id }); await arjun.post(`/team/answers/${ref}`, { body: good + ' Second answer.', p: ['1', '2'], do: 'send' }); await farhan.post(`/team/review/${ref}`, { ck: ['0', '1', '2', '3', '4', '5'], do: 'approve' });
  assert.equal(await status(ref), 'answered');
  assert.equal((await p.post(`/questions/${ref}/more`, { body: 'One more thing please' })).statusCode, 400);
});
test('review rules: six checks, a note to send back, never your own', async () => {
  const { ref } = await send(), priya = await as('priya'), arjun = await as('arjun'), farhan = await as('farhan');
  await priya.post(`/team/inbox/${ref}/delegate`, { expert: arjun.id });
  assert.equal((await arjun.post(`/team/answers/${ref}`, { body: good, p: ['1'], do: 'send' })).statusCode, 400, 'both statements needed');
  await arjun.post(`/team/answers/${ref}`, { body: good, p: ['1', '2'], do: 'send' });
  assert.equal((await farhan.post(`/team/review/${ref}`, { ck: ['0', '0', '0', '0', '0', '0'], do: 'approve' })).statusCode, 400, 'same check six times does not count');
  assert.equal((await farhan.post(`/team/review/${ref}`, { do: 'back' })).statusCode, 400);
  await db.q(`INSERT INTO grants(user_id,role) VALUES($1,'reviewer')`, [arjun.id]);
  assert.equal((await arjun.post(`/team/review/${ref}`, { ck: ['0', '1', '2', '3', '4', '5'], do: 'approve' })).statusCode, 403);
  await db.q(`DELETE FROM grants WHERE user_id=$1 AND role='reviewer'`, [arjun.id]);
  await farhan.post(`/team/review/${ref}`, { do: 'back', note: 'Add the official source' });
  assert.match((await arjun.get('/team/answers/' + ref)).body, /Add the official source/);
  const both = await Promise.all([arjun.post(`/team/answers/${ref}`, { body: good, p: ['1', '2'], do: 'send' }), arjun.post(`/team/answers/${ref}`, { body: good, p: ['1', '2'], do: 'send' })]);
  assert.deepEqual(both.map(r => r.statusCode).sort(), [303, 400], 'a double press sends once');
});
test('an expert can ask for detail, and can return a question', async () => {
  const { p, ref } = await send(), priya = await as('priya'), arjun = await as('arjun');
  await priya.post(`/team/inbox/${ref}/delegate`, { expert: arjun.id });
  await arjun.post(`/team/answers/${ref}/clarify`, { body: 'Do you have a written agreement?' });
  assert.match((await p.get('/questions/' + ref)).body, /Do you have a written agreement/);
  await p.post(`/questions/${ref}/reply`, { body: 'Yes, for one year.' }); assert.equal(await status(ref), 'assigned');
  await arjun.post(`/team/answers/${ref}/return`, { why: 'I know the landlord' }); assert.equal(await status(ref), 'new');
  assert.doesNotMatch((await p.get('/questions/' + ref)).body, /I know the landlord/, 'team notes stay private');
});
test('the team never sees who asked', async () => {
  const { ref } = await send(undefined, { name: 'Zubeda Unique', email: 'zubeda@demo.test', phone: '9123456789' }), priya = await as('priya'), arjun = await as('arjun'), farhan = await as('farhan'), pages = [(await priya.get('/team/inbox/' + ref)).body];
  await priya.post(`/team/inbox/${ref}/delegate`, { expert: arjun.id }); pages.push((await arjun.get('/team/answers/' + ref)).body);
  await arjun.post(`/team/answers/${ref}`, { body: good, p: ['1', '2'], do: 'send' }); pages.push((await farhan.get('/team/review/' + ref)).body);
  for (const b of pages) { assert.match(b, /My landlord wants me/); assert.doesNotMatch(b, /Zubeda|zubeda@|9123456789/) }
});
test('each role opens only its own pages', async () => {
  const { ref } = await send(); const open: Record<string, string[]> = { priya: ['/team/inbox', '/team/answers', '/team/reports', '/team/reports.csv', '/team/inbox/' + ref], arjun: ['/team/answers'], farhan: ['/team/review'], latha: ['/team/verify'], kiran: ['/office/content', '/office/people', '/office/chapters', '/office/complaints', '/office/guide/new', '/office/post/new?kind=event', '/office/media', '/office/media/new?kind=video', '/office/pages', '/office/pages/about', '/office/experts', '/team/reports', '/team/reports.csv'], asha: [] };
  const all = [...new Set(Object.values(open).flat())];
  for (const [n, ok] of Object.entries(open)) { const p = await as(n); for (const u of all) assert.equal((await p.get(u)).statusCode, ok.includes(u) ? 200 : 403, `${n} ${u}`); for (const u of ['/account', '/account/questions', '/account/messages', '/account/profile', '/account/verification', '/account/membership', '/account/download']) assert.equal((await p.get(u)).statusCode, 200, `${n} ${u}`) }
  const anon = new Person(); for (const u of [...all, '/account']) assert.equal((await anon.get(u)).statusCode, 303, u);
  assert.equal((await (await as('sana')).get('/team/inbox/' + ref)).statusCode, 403, 'another head cannot open it');
});
test('late questions remind the head, then move up', async () => {
  const { ref } = await send();
  await db.q(`UPDATE questions SET due_at=now()-interval '1 hour' WHERE ref=$1`, [ref]);
  await escalate(db); await escalate(db);
  const get = () => db.one(`SELECT q.*,c.slug,(SELECT count(*)::int FROM events e WHERE e.question_id=q.id AND type='reminded') n FROM questions q JOIN chapters c ON c.id=q.chapter_id WHERE ref=$1`, [ref]);
  let q = await get(); assert.equal(q.n, 1, 'one reminder only'); assert.equal(q.slug, 'hyderabad');
  await db.q(`UPDATE questions SET due_at=now()-interval '25 hours' WHERE ref=$1`, [ref]); await escalate(db); q = await get(); assert.equal(q.slug, 'telangana');
  await db.q(`UPDATE questions SET due_at=now()-interval '25 hours' WHERE ref=$1`, [ref]); await escalate(db); q = await get(); assert.equal(q.slug, 'national');
});
test('questions reach the right team', async () => {
  for (const [state, district, subject, slug] of [['Telangana', 'hyderabad', 'tax', 'hyderabad'], ['Telangana', 'Warangal', 'law', 'telangana'], ['Kerala', 'Kochi', 'law', 'national']]) { const { ref } = await send(undefined, { state, district, subject }); assert.equal((await db.one(`SELECT c.slug FROM questions q JOIN chapters c ON c.id=q.chapter_id WHERE ref=$1`, [ref])).slug, slug) }
});
test('danger, ID numbers and bad details are caught', async () => {
  const p = new Person(), n = async () => (await db.one(`SELECT count(*)::int n FROM questions`)).n, start = await n();
  let r = await p.post('/ask', { ...Q, body: 'My husband is hitting me and I am scared.' }); assert.match(r.body, /Call 112/); assert.match(r.body, /name="safe"/);
  for (const bad of [{ body: 'My number is 1234 5678 9012, please help me' }, { email: 'nope' }, { phone: '123' }, { state: 'Atlantis' }, { agree: '' }, { body: 'help' }]) assert.equal((await p.post('/ask', { ...Q, ...bad })).statusCode, 400, JSON.stringify(bad));
  assert.equal(await n(), start);
  const s = await send(p, { body: 'My husband is hitting me and I am scared.', safe: '1' }); assert.equal((await db.one(`SELECT urgent FROM questions WHERE ref=$1`, [s.ref])).urgent, true);
});
test('sign-in codes: right code once, five tries, safe return address', async () => {
  const p = new Person(); await p.post('/signin', { email: 'New@Demo.test', next: '/account/profile' });
  const code = async (e: string) => (await db.one(`SELECT subject FROM emails WHERE to_email=$1 ORDER BY id DESC LIMIT 1`, [e])).subject.match(/\d{6}/)[0];
  const c = await code('new@demo.test'); assert.equal((await p.post('/signin/code', { code: c === '000000' ? '111111' : '000000' })).statusCode, 400);
  const twin = Object.assign(new Person(), { jar: { ...p.jar } }); const r = await p.post('/signin/code', { code: c }); assert.equal(r.headers.location, '/account/profile'); assert.equal((await p.get('/account')).statusCode, 200);
  assert.equal((await twin.post('/signin/code', { code: c })).statusCode, 400, 'used once only');
  const x = new Person(); await x.post('/signin', { email: 'guess@demo.test', next: '//evil.test' }); const real = await code('guess@demo.test'), wrong = real === '000000' ? '111111' : '000000';
  await Promise.all(Array.from({ length: 5 }, () => x.post('/signin/code', { code: wrong }))); assert.equal((await x.post('/signin/code', { code: real })).statusCode, 400, 'locked after five');
  const y = new Person(); await y.post('/signin', { email: 'y@demo.test', next: '//evil.test' }); assert.equal((await y.post('/signin/code', { code: await code('y@demo.test') })).headers.location, '/account?ok=welcome');
  await p.post('/signout'); assert.equal((await p.get('/account')).statusCode, 303);
});
test('apply, get approved, pay in parts', async () => {
  const asha = await as('asha'), latha = await as('latha'), pdf = Buffer.from('%PDF-1.4 sample'), files = async () => (await db.one(`SELECT count(*)::int n FROM files WHERE kind='proof'`)).n;
  assert.equal((await asha.post('/account/membership', { plan: 'half', part: 1, outcome: 'works' })).statusCode, 400, 'no paying before approval');
  assert.equal((await asha.upload(Buffer.from('<script>'))).statusCode, 400, 'only real PDF, JPG or PNG');
  assert.equal((await asha.upload(pdf)).statusCode, 303); assert.equal((await asha.upload(pdf)).statusCode, 400, 'one at a time'); assert.equal(await files(), 1);
  const a = await db.one(`SELECT * FROM applications WHERE user_id=$1`, [asha.id]), u = '/team/verify/' + a.id;
  assert.equal((await asha.get(u + '/document')).statusCode, 403); const d = await latha.get(u + '/document'); assert.equal(d.body, '%PDF-1.4 sample'); assert.match(d.headers['content-disposition'], /^attachment/); assert.match((await latha.get(u)).body, /Opened by Latha/);
  await latha.post(u, { decision: 'more', note: 'Please add the second page' }); assert.equal((await asha.upload(pdf)).statusCode, 303); assert.equal(await files(), 1);
  assert.equal((await latha.post(u, { decision: 'approve', ck: ['0'] })).statusCode, 400); assert.equal((await latha.post(u, { decision: 'approve', ck: ['0', '1', '2', '3'] })).statusCode, 303); assert.equal(await files(), 0, 'document deleted after the decision');
  assert.equal((await asha.post('/account/membership', { plan: 'half', part: 1, outcome: 'fails' })).statusCode, 400);
  assert.equal((await asha.post('/account/membership', { plan: 'half', part: 1, outcome: 'works' })).statusCode, 400, 'terms first');
  const two = await Promise.all([1, 2].map(() => asha.post('/account/membership', { plan: 'half', part: 1, terms: '1', outcome: 'works' }))); assert.deepEqual(two.map(r => r.statusCode).sort(), [303, 400], 'a double press pays once');
  const pays = await db.q(`SELECT amount,paid_at FROM payments WHERE membership_id=(SELECT id FROM memberships WHERE user_id=$1) ORDER BY part`, [asha.id]); assert.equal(pays.length, 4); assert.equal(pays.reduce((n: number, x: any) => n + x.amount, 0), 1000); assert.equal(pays.filter((x: any) => x.paid_at).length, 1);
  assert.match((await asha.get('/account/membership')).body, /DEMO-M-/);
});
test('renewal: only near the end, from the old end date, with the old term kept', async () => {
  const u = await as('asha'), pay = { plan: 'once', part: 1, terms: '1', outcome: 'works' };
  await db.q(`UPDATE payments SET paid_at=now() WHERE paid_at IS NULL`);
  assert.equal((await u.post('/account/membership', pay)).statusCode, 400, 'two years left');
  await db.q(`UPDATE memberships SET ends_at=now()+interval '20 days' WHERE user_id=$1`, [u.id]);
  assert.match((await u.get('/account/membership')).body, /Renew for two more years/);
  const two = await Promise.all([1, 2].map(() => u.post('/account/membership', pay))); assert.deepEqual(two.map(r => r.statusCode).sort(), [303, 400]);
  const m = await db.one(`SELECT term, ends_at>now()+interval '2 years' AS later FROM memberships WHERE user_id=$1`, [u.id]); assert.deepEqual([m.term, m.later], [2, true]);
  assert.equal((await db.q(`SELECT 1 FROM payments p JOIN memberships m ON m.id=p.membership_id WHERE p.term=1 AND m.user_id=$1`, [u.id])).length, 4); assert.equal((await db.q(`SELECT 1 FROM consents WHERE kind='Membership terms'`)).length, 2);
});
test('office: reuse needs consent, roles need reasons, complaints get replies', async () => {
  const kiran = await as('kiran'), no = await answered({ email: 'no@demo.test' }), yes = await answered({ email: 'yes@demo.test', reuse: '1' }), id = async (r: string) => (await db.one(`SELECT id FROM questions WHERE ref=$1`, [r])).id;
  assert.equal((await kiran.post('/office/reuse/' + await id(no.ref))).statusCode, 404); const g = (await kiran.post('/office/reuse/' + await id(yes.ref))).headers.location;
  const v = { title: 'Leaving a rented home', subject: 'law', summary: 'What to check first.', body: good, sources: '' }; assert.equal((await kiran.post(g, { ...v, do: 'publish' })).statusCode, 400); assert.equal((await kiran.post(g, { ...v, clean: '1', by: 'Test Checker, lawyer', due: soon(90), do: 'publish' })).statusCode, 303); assert.doesNotMatch((await new Person().get('/help')).body, /Leaving a rented home/, 'not live yet'); assert.equal((await approve(kiran, v.title)).statusCode, 403, 'never your own'); assert.equal((await approve(await as('nisha'), v.title)).statusCode, 303); assert.match((await new Person().get('/help')).body, /Leaving a rented home/);
  assert.equal((await kiran.post('/office/post/new', { kind: 'event', title: 'Open day', body: 'Come and ask.', at: '2030-01-05T11:00', place: 'Online', do: 'publish' })).statusCode, 303); assert.match((await new Person().get('/updates')).body, /Open day/);
  assert.equal((await kiran.post('/office/people', { email: 'kiran@demo.test', role: 'reviewer', reason: 'x' })).statusCode, 400, 'no self promotion');
  await kiran.post('/office/people', { email: 'asha@demo.test', role: 'verifier', reason: 'Test' }); const asha = await as('asha'); assert.equal((await asha.get('/team/verify')).statusCode, 200);
  const grant = await db.one(`SELECT id FROM grants WHERE user_id=$1 AND ended_at IS NULL`, [asha.id]); await kiran.post(`/office/people/${grant.id}/remove`, { reason: 'Test' }); assert.equal((await asha.get('/team/verify')).statusCode, 403, 'removed at once');
  await new Person().post('/complaints', { about: 'A late answer', body: 'I waited too long for this.', name: 'Test', email: 'c@demo.test' }); const k = await db.one(`SELECT id FROM complaints ORDER BY id DESC LIMIT 1`); await kiran.post('/office/complaints/' + k.id, { reply: 'We are sorry. We have fixed it.' }); assert.match((await db.one(`SELECT body FROM emails WHERE to_email='c@demo.test' ORDER BY id DESC LIMIT 1`)).body, /fixed it/);
});
test('photos: redrawn without hidden details, public only when published', async () => {
  const kiran = await as('kiran'), anon = new Person(), noise = Buffer.from(Array.from({ length: 900 * 900 * 3 }, () => Math.random() * 255));
  const jpg = await sharp(noise, { raw: { width: 900, height: 900, channels: 3 } }).withExif({ IFD0: { Copyright: 'secret-place' } }).jpeg({ quality: 95 }).toBuffer(); assert.ok(jpg.length > 300_000 && jpg.includes('secret-place'));
  const f = { kind: 'photo', title: 'Unique open day', caption: '', album: 'Spring', taken: '2026-03-04' };
  assert.equal((await kiran.send('/office/media/new', { ...f, agreed: '1', do: 'publish' }, Buffer.from('<svg onload=alert(1)>'))).statusCode, 400);
  assert.equal((await kiran.send('/office/media/new', { ...f, do: 'publish' }, jpg)).statusCode, 400, 'permission box needed');
  assert.equal((await (await as('priya')).send('/office/media/new', { ...f, agreed: '1', do: 'publish' }, jpg)).statusCode, 403);
  assert.equal((await kiran.send('/office/media/new', { ...f, do: 'draft' }, jpg)).statusCode, 303);
  const m = await db.one(`SELECT * FROM media WHERE title='Unique open day'`), u = '/photo/' + m.id;
  assert.equal((await anon.get(u)).statusCode, 404, 'a draft photo is private'); assert.equal((await kiran.get(u)).statusCode, 200);
  assert.match((await kiran.get('/office/media/' + m.id)).body, /value="2026-03-04"/);
  assert.equal((await kiran.send('/office/media/' + m.id, { ...f, agreed: '1', do: 'publish' })).statusCode, 303);
  const r = await anon.get(u); assert.equal(r.headers['content-type'], 'image/webp'); assert.equal(r.rawPayload.includes('secret-place'), false);
  assert.match((await anon.get('/gallery?album=Spring')).body, /Unique open day/); assert.doesNotMatch((await anon.get('/gallery?album=Jharkhand')).body, /Unique open day/); assert.match((await anon.get('/search?q=unique')).body, /Unique open day/);
  const v = { kind: 'video', title: 'A talk', agreed: '1', do: 'publish' }; for (const bad of ['javascript:alert(1)', 'http://example.com/a', 'https://user@example.com/']) assert.equal((await kiran.send('/office/media/new', { ...v, url: bad })).statusCode, 400, bad);
  assert.equal((await kiran.send('/office/media/new', { ...v, url: 'https://example.com/watch?v=1' })).statusCode, 303); assert.match((await anon.get('/gallery')).body, /href="https:\/\/example.com\/watch\?v=1" target="_blank" rel="noopener/);
  assert.equal((await kiran.post(`/office/media/${m.id}/delete`, { sure: '1' })).statusCode, 303); assert.equal((await anon.get(u)).statusCode, 404); assert.equal(await db.one(`SELECT 1 FROM files WHERE key=$1`, [m.photo]), undefined, 'the file goes too');
});
test('a profile photo is private unless a team lead shows it', async () => {
  const img = await sharp({ create: { width: 50, height: 90, channels: 3, background: 'red' } }).png().toBuffer(), anon = new Person(), priya = await as('priya'), asha = await as('meera');
  assert.equal((await priya.send('/account/photo', { do: 'save' }, img)).statusCode, 303); assert.equal((await priya.get('/account/photo')).statusCode, 200); assert.equal((await anon.get(`/leaders/${priya.id}/photo`)).statusCode, 404);
  await priya.send('/account/photo', { do: 'save', show: '1' }); assert.equal((await anon.get(`/leaders/${priya.id}/photo`)).statusCode, 200); assert.match((await anon.get('/leaders')).body, new RegExp(`/leaders/${priya.id}/photo`));
  await asha.send('/account/photo', { do: 'save', show: '1' }, img); assert.equal((await anon.get(`/leaders/${asha.id}/photo`)).statusCode, 404, 'only leads can show one');
  await priya.send('/account/photo', { do: 'remove' }); assert.equal((await anon.get(`/leaders/${priya.id}/photo`)).statusCode, 404);
});
test('site pages: preview, publish, bring back, no unsafe links', async () => {
  const kiran = await as('kiran'), anon = new Person(), u = '/office/pages/about', v = { title: 'New heading', lead: 'New line', body: 'Hello [join us](/join) and [bad](javascript:alert(1)) <b>x</b>' };
  assert.match((await kiran.post(u, { ...v, do: 'preview' })).body, /Nothing is saved yet/); assert.doesNotMatch((await anon.get('/about')).body, /New heading/);
  assert.equal((await kiran.post(u, { ...v, do: 'publish' })).statusCode, 400); await kiran.post(u, { ...v, agreed: '1', do: 'publish' });
  const b = (await anon.get('/about')).body; assert.match(b, /New heading/); assert.match(b, /<a href="\/join">join us/); assert.doesNotMatch(b, /href="javascript|<b>x/);
  const first = await db.one(`SELECT id FROM pages WHERE slug='about' ORDER BY id LIMIT 1`); await kiran.post(u, { ...v, title: 'Third heading', agreed: '1', do: 'publish' }); await kiran.post(`${u}/restore/${first.id}`); assert.match((await anon.get('/about')).body, /New heading/);
  assert.equal((await kiran.get('/office/pages/constructor')).statusCode, 404);
  const img = await sharp({ create: { width: 50, height: 90, channels: 3, background: 'red' } }).png().toBuffer(); assert.equal((await kiran.send('/office/pages/chairman/photo', { agreed: '1', do: 'save' }, img)).statusCode, 303); assert.equal((await anon.get('/chairman/photo')).statusCode, 200); assert.match((await anon.get('/')).body, /\/chairman\/photo/);
});
test('an old guide leaves search until someone checks it again', async () => {
  const anon = new Person(), kiran = await as('kiran'), g = await db.one(`SELECT * FROM guides WHERE slug LIKE 'papers-you%'`), find = async () => /papers-you-may/.test((await anon.get('/search?q=gst')).body);
  assert.equal(await find(), true); await db.q(`UPDATE guides SET review_due=now()-interval '1 day' WHERE id=$1`, [g.id]); assert.equal(await find(), false); assert.doesNotMatch((await anon.get('/help')).body, /papers-you-may/); assert.match((await anon.get('/help/' + g.slug)).body, /due to check this guide again/);
  const n = async () => (await db.one(`SELECT count(*)::int n FROM emails WHERE subject LIKE 'Please check a guide%' AND to_email='kiran@demo.test'`)).n; await upkeep(db); await upkeep(db); assert.equal(await n(), 1, 'one reminder');
  const v = { title: g.title, subject: g.subject, summary: g.summary, body: g.body, sources: g.sources, clean: '1', do: 'publish' }; assert.equal((await kiran.post('/office/guide/' + g.id, { ...v, due: soon(90) })).statusCode, 400); assert.equal((await kiran.post('/office/guide/' + g.id, { ...v, by: 'A. Checker', due: soon(-1) })).statusCode, 400);
  await kiran.post('/office/guide/' + g.id, { ...v, by: 'A. Checker', due: soon(90) }); assert.equal(await find(), false); await approve(await as('nisha'), g.title); assert.equal(await find(), true); assert.match((await anon.get('/help/' + g.slug)).body, /Checked by A. Checker/);
});
test('suspended and expired experts lose access, and questions go back', async () => {
  const kiran = await as('kiran'), priya = await as('priya'), meera = await as('meera'), { p, ref } = await send(undefined, { subject: 'tax' }), give = () => priya.post(`/team/inbox/${ref}/delegate`, { expert: meera.id });
  await give(); await meera.post(`/team/answers/${ref}/clarify`, { body: 'Which year is this for?' });
  const gs = await db.q(`SELECT id FROM grants WHERE user_id=$1 AND role='expert'`, [meera.id]), act = (id: number, f: any) => kiran.post('/office/experts/' + id, f);
  assert.equal((await act(gs[0].id, { do: 'suspend' })).statusCode, 400, 'a reason is needed'); for (const g of gs) assert.equal((await act(g.id, { do: 'suspend', reason: 'Test' })).statusCode, 303);
  assert.equal((await meera.get('/team/answers')).statusCode, 403); assert.equal(await status(ref), 'waiting'); assert.equal((await p.post(`/questions/${ref}/reply`, { body: 'This year.' })).statusCode, 303); assert.equal(await status(ref), 'new'); assert.equal((await give()).statusCode, 400);
  for (const g of gs) await act(g.id, { do: 'resume', reason: 'Test' }); assert.equal((await give()).statusCode, 303); assert.equal(await status(ref), 'assigned');
  await db.q(`UPDATE grants SET expires_at=now()-interval '1 minute' WHERE user_id=$1`, [meera.id]); assert.equal((await meera.get('/team/answers')).statusCode, 403, 'ends at once, before the job runs'); await upkeep(db); assert.equal(await status(ref), 'new');
  assert.equal((await kiran.post('/office/people', { email: 'meera@demo.test', role: 'expert', subject: 'tax', reason: 'x', until: soon(300) })).statusCode, 400, 'say what was checked'); assert.equal((await kiran.post('/office/people', { email: 'meera@demo.test', role: 'expert', subject: 'tax', reason: 'x', credential: 'Registration seen', until: soon(300) })).statusCode, 303); assert.equal((await meera.get('/team/answers')).statusCode, 200);
});
test('messages: only your own, unread count, updates only for people who asked', async () => {
  const meera = await as('meera'), kiran = await as('kiran'), farhan = await as('farhan'); await meera.post('/account/messages/choices', { news: '1' });
  const v = { kind: 'update', title: 'Unique news', body: 'Something new.', tell: '1', do: 'publish' }; await kiran.post('/office/post/new', v); const x = await db.one(`SELECT id FROM posts WHERE title='Unique news'`); await kiran.post('/office/post/' + x.id, v);
  const got = await db.q(`SELECT * FROM emails WHERE subject='Unique news'`); assert.deepEqual(got.map((e: any) => e.to_email), ['meera@demo.test'], 'once, to the right person');
  assert.match((await meera.get('/account/messages')).body, /Unique news/); assert.doesNotMatch((await farhan.get('/account/messages')).body, /Unique news/); assert.equal((await farhan.post(`/account/messages/${got[0].id}/open`)).statusCode, 404);
  assert.equal((await meera.post(`/account/messages/${got[0].id}/open`)).headers.location, '/updates'); await meera.post('/account/messages/read'); assert.doesNotMatch((await meera.get('/account')).body, /new messages/);
});
test('search covers guides, people, chapters, events and phone numbers', async () => {
  const p = new Person(); for (const [q, want] of [['rent deposit', /your-landlord-will-not/], ['priya', /Head, Hyderabad/], ['hyderabad', /chapters\/hyderabad/], ['yaskhi', /Chairman/], ['legal aid', /15100/], ['dignity at exit', /Dignity at Exit: panel discussion/]] as const) assert.match((await p.get('/search?q=' + encodeURIComponent(q))).body, want, q);
  assert.match((await p.get('/search?q=zzzqqq')).body, /We found nothing/); assert.doesNotMatch((await p.get('/search?q=meera')).body, /Meera S/, 'experts are not listed'); assert.match((await p.get('/updates')).body, /Past events/);
  assert.match((await p.get('/search?q=' + encodeURIComponent('my husband is hitting me'))).body, /Call 112/);
});
test('safety: other sites cannot post, scripts are shown as text, accounts can close', async () => {
  const p = new Person(); assert.equal((await p.post('/ask', Q, { origin: 'https://evil.test' })).statusCode, 403); assert.equal((await p.post('/ask', Q, { 'sec-fetch-site': 'cross-site' })).statusCode, 403);
  const { p: v, ref } = await send(undefined, { body: '<script>alert(1)</script> Can my landlord do this to me?' }); const b = (await v.get('/questions/' + ref)).body; assert.doesNotMatch(b, /<script>alert/); assert.match(b, /&lt;script&gt;/);
  assert.match((await p.get('/')).headers['content-security-policy'], /default-src 'self'/); assert.equal((await p.get("/chapters?district=%27%20OR%201%3D1--")).statusCode, 200); assert.equal((await p.get('/static/../src/config.ts')).statusCode, 404);
  const asha = await as('asha'); const mine = await send(asha, { email: 'asha@demo.test' }); assert.equal((await asha.post('/account/close', {})).statusCode, 400); await asha.post('/account/close', { sure: '1' }); assert.equal((await asha.get('/account')).statusCode, 303);
  const q = await db.one(`SELECT * FROM questions WHERE ref=$1`, [mine.ref]); assert.deepEqual([q.name, q.email, q.phone], ['Closed account', '', '']);
});

test('database settings: private schema, checked certificate, clear mistakes', () => {
  const base = 'postgresql://postgres.abc:[YOUR-PASSWORD]@aws-0-x.pooler.supabase.com:5432/postgres', ca = { DATABASE_CA_FILE: 'package.json' }, no = (url: string, env: any, why: RegExp) => assert.throws(() => connection(url, env), why);
  const c = connection(base + '?sslmode=no-verify', { ...ca, DATABASE_PASSWORD: 'p@ss/w:rd#%' }); assert.equal(decodeURIComponent(new URL(c.connectionString!).password), 'p@ss/w:rd#%'); assert.equal((c.ssl as any).rejectUnauthorized, true); assert.ok((c.ssl as any).ca); assert.equal(c.schema, 'aipc'); assert.doesNotMatch(c.connectionString!, /sslmode/);
  assert.equal(new URL(connection(base.replace('[YOUR-PASSWORD]', 'a%zz9'), ca).connectionString!).password, 'a%25zz9');
  no(base, ca, /DATABASE_PASSWORD/); no(base, { DATABASE_PASSWORD: 'x' }, /DATABASE_CA_FILE/); no(base, { DATABASE_PASSWORD: 'x', DATABASE_CA_FILE: 'nope.crt' }, /missing/); no(base.replace('5432', '6543'), { ...ca, DATABASE_PASSWORD: 'x' }, /Session pooler/); no(base, { ...ca, DATABASE_PASSWORD: 'x', DATABASE_SCHEMA: 'public' }, /public schema/); no('https://abc.supabase.co', ca, /postgresql/);
});

/** Asha closed the account above, so the later tests use Nila. */
test('a second member joins the tests', async () => { await db.q(`INSERT INTO users(email,name,demo_note) VALUES('nila@demo.test','Nila','Test')`) });
test('backup codes work once and never show again', async () => {
  const u = await as('meera'), body = (await u.post('/account/codes')).body, codes = [...body.matchAll(/<li>([a-f0-9 ]{14})<\/li>/g)].map(m => m[1]); assert.equal(codes.length, 8);
  assert.equal(JSON.stringify(await db.q(`SELECT * FROM backup_codes`)).includes(codes[0].replace(/ /g, '')), false, 'only a hash is kept');
  const p = new Person(), go = (code: string, email = 'meera@demo.test') => p.post('/signin/backup', { email, code });
  assert.equal((await go('0000 0000 0000')).statusCode, 400); assert.equal((await go(codes[0], 'priya@demo.test')).statusCode, 400); assert.equal((await go(codes[0].toUpperCase())).statusCode, 303); assert.equal((await p.get('/account')).statusCode, 200);
  assert.equal((await new Person().post('/signin/backup', { email: 'meera@demo.test', code: codes[0] })).statusCode, 400, 'used');
  await u.post('/account/codes'); assert.equal((await new Person().post('/signin/backup', { email: 'meera@demo.test', code: codes[1] })).statusCode, 400, 'old set stops');
});
test('privacy choices: agreements are kept in words and optional ones can be taken back', async () => {
  const s = await answered({ email: 'nila@demo.test', reuse: '1' }), u = await as('nila'), other = await as('meera'), x = await db.one(`SELECT * FROM consents WHERE ref=$1 AND kind='Helping others'`, [s.ref]), must = await db.one(`SELECT * FROM consents WHERE ref=$1 AND kind='Answering my question'`, [s.ref]);
  assert.match((await u.get('/account/privacy')).body, new RegExp(s.ref)); assert.equal((await other.post(`/account/privacy/${x.id}/withdraw`)).statusCode, 404); assert.equal((await u.post(`/account/privacy/${must.id}/withdraw`)).statusCode, 404);
  assert.equal((await u.post(`/account/privacy/${x.id}/withdraw`)).statusCode, 303); assert.equal((await db.one(`SELECT reuse_ok FROM questions WHERE ref=$1`, [s.ref])).reuse_ok, false);
});
test('a wrong answer is called back, and an unapproved expert cannot take it', async () => {
  const s = await answered({ email: 'wrong@demo.test' }), other = await as('sana'), kiran = await as('kiran');
  assert.equal((await kiran.post(`/team/inbox/${s.ref}/correct`, { why: 'The notice period is wrong.' })).statusCode, 403); assert.equal((await s.priya.post(`/team/inbox/${s.ref}/correct`, { why: 'x' })).statusCode, 400);
  assert.equal((await s.priya.post(`/team/inbox/${s.ref}/correct`, { why: 'The notice period is wrong.' })).statusCode, 303); assert.equal(await status(s.ref), 'new');
  assert.match((await db.one(`SELECT subject FROM emails WHERE to_email='wrong@demo.test' ORDER BY id DESC LIMIT 1`)).subject, /Please wait/); const seen = (await s.p.get('/questions/' + s.ref)).body; assert.match(seen, /Please wait for the new one/); assert.doesNotMatch(seen, /notice period is wrong/, 'the inside note stays inside');
  await db.q(`UPDATE questions SET subject='work' WHERE ref=$1`, [s.ref]); const fits = (await db.one(`SELECT 'work'=ANY(string_to_array(subjects,',')) f FROM grants WHERE user_id=$1 AND role='expert'`, [s.arjun.id]).catch(() => null));
  if (fits && !fits.f) assert.equal((await s.priya.post(`/team/inbox/${s.ref}/delegate`, { expert: s.arjun.id })).statusCode, 400); void other;
});
test('guides keep versions, corrections, place and language', async () => {
  const kiran = await as('kiran'), v = { title: 'Rent in Kerala', subject: 'law', summary: 'What to check first.', body: good, sources: '', state: 'Kerala', language: 'Hindi', clean: '1', by: 'Test Checker, lawyer', due: soon(90), do: 'publish' }, anon = new Person();
  const at = (await kiran.post('/office/guide/new', v)).headers.location.split('?')[0]; const g = await db.one(`SELECT * FROM guides WHERE title='Rent in Kerala'`), edit = '/office/guide/' + g.id; void at;
  assert.equal((await kiran.post(edit, { ...v, body: good + ' Ask for a receipt.', correction: 'We added the receipt step.' })).statusCode, 303); assert.equal((await db.q(`SELECT 1 FROM guide_versions WHERE guide_id=$1`, [g.id])).length, 2); assert.match((await kiran.get(edit)).body, /Saved versions/);
  assert.equal((await anon.get('/help/' + g.slug)).statusCode, 404); await approve(await as('nisha'), v.title);
  assert.match((await anon.get('/help/' + g.slug)).body, /We added the receipt step/);
  assert.match((await anon.get('/help?state=Kerala&language=Hindi')).body, /Rent in Kerala/); assert.doesNotMatch((await anon.get('/help?state=Goa')).body, /Rent in Kerala/); assert.doesNotMatch((await anon.get('/help?language=Telugu')).body, /Rent in Kerala/);
});
test('a new chapter waits for a head, and every action is in the log', async () => {
  const kiran = await as('kiran'), priya = await as('priya'), c = { name: 'Warangal', level: 'district', state: 'Telangana', district: 'Warangal', about: 'Test' };
  assert.equal((await priya.post('/office/chapters', c)).statusCode, 403); assert.equal((await kiran.post('/office/chapters', c)).statusCode, 303); assert.equal((await kiran.post('/office/chapters', c)).statusCode, 400, 'no doubles');
  const s = await send(undefined, { district: 'Warangal' }); assert.notEqual((await db.one(`SELECT c.name FROM questions q JOIN chapters c ON c.id=q.chapter_id WHERE ref=$1`, [s.ref])).name, 'Warangal');
  assert.match((await kiran.get('/office/activity?q=warangal')).body, /chapter added/); assert.equal((await priya.get('/office/activity')).statusCode, 403); assert.match((await new Person().get('/chapters?state=Telangana')).body, /Warangal/);
});
test('the topics, the map and the story lead somewhere real', async () => {
  const p = new Person(), home = (await p.get('/')).body, story = (await p.get('/story')).body;
  assert.equal(home.match(/href="\/chapters\?state=/g)!.length, 36); assert.match(home, /Telangana, \d+ local team/); assert.doesNotMatch(home, /href="tel:(1930|112)"/); assert.match(home, /href="https:\/\/x\.com\/profcong"/); assert.doesNotMatch((await p.get('/ask')).body, /tel:112/);
  assert.match((await p.get('/chapters?state=Goa')).body, /No local team here yet/); assert.match((await p.get('/chapters?state=Telangana')).body, /Local teams here read/);
  const goa = (await p.get('/chapters?state=Goa')).body, hyd = (await p.get('/chapters?state=Telangana&district=Hyderabad')).body, med = (await p.get('/chapters?state=Telangana&district=Medak')).body;
  assert.equal(goa.match(/href="\/chapters\?state=Goa&amp;district=/g)!.length, 2); assert.match(goa, /<option[^>]*>North Goa/); assert.equal(hyd.match(/data-n="[^"]+" data-at/g)!.length, 36 + 33);
  assert.match(hyd, /The chapter here reads your question first/); assert.match(hyd, /data-n="Hyderabad"[^>]*aria-current="true"/); assert.match(med, /The state team reads your question/);
  assert.match(hyd, /href="\/ask\?state=Telangana&(amp;)?district=Hyderabad"/); const ask = (await p.get('/ask?state=Goa&district=North%20Goa')).body; assert.match(ask, /<option[^>]*selected[^>]*>Goa/); assert.match(ask, /name="district"[^>]*value="North Goa"/);
  assert.doesNotMatch((await p.get('/chapters?state=Goa&district=%22%3E%3Cscript%3Ex')).body, /"><script>x/);
  assert.equal(story.match(/class="stamp"/g)!.length, 11); assert.equal(story.match(/class="srcl" href="https:/g)!.length, 11, 'every stamp has a source'); assert.equal(story.match(/class="y"/g)!.length, 50);
  assert.match((await p.get('/search?q=ambedkar')).body, /Ambedkar/);
});
test('leaders can be filtered', async () => { const p = new Person(), n = async (q: string) => ((await p.get('/leaders?' + q)).body.match(/demo person|Demo person/g) ?? []).length; assert.ok(await n('level=state') > 0); assert.ok(await n('level=state') < await n('')); assert.match((await p.get('/leaders?state=Goa&level=district')).body, /No team fits that yet/) });
test('Telugu covers the visitor pages but never changes what people wrote', async () => {
  const { inTelugu } = await import('../src/i18n.ts');
  assert.equal(inTelugu('<div data-as-written><div>Yes</div>No</div><b>No</b><script>"Yes"</script><textarea>Yes</textarea>'), '<div data-as-written><div>Yes</div>No</div><b>లేదు</b><script>"Yes"</script><textarea>Yes</textarea>');
  assert.equal(inTelugu('<b>Hello, &lt;script&gt;x</b>').includes('<script>'), false); assert.equal(inTelugu('<img alt="Yes">x'), '<img alt="అవును">x');
  const p = new Person(); await p.post('/language', { to: 'te', back: '/' });
  for (const u of ['/', '/help', '/chapters', '/story', '/leaders', '/contact', '/join', '/ask', '/signin', '/complaints', '/gallery']) { const b = (await p.get(u)).body, main = b.slice(b.indexOf('<h1'), b.indexOf('<footer')).replace(/<select[\s\S]*?<\/select>/g, ''); assert.match(main.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1], /[\u0C00-\u0C7F]/, u) }
});
test('live email: codes first, tries again, and used codes are wiped', async () => {
  const { deliver } = await import('../src/email.ts'), at: string[] = []; await db.q(`DELETE FROM emails`);
  const put = (s: string, b = 'x') => db.q(`INSERT INTO emails(to_email,subject,body,link,link_label,status) VALUES('a@demo.test',$1,$2,'','','queued')`, [s, b]);
  await put('News'); await put('Your sign-in code: 123456', 'Your code is 123456'); await put('Breaks');
  const go = async (m: any) => { if (m.subject === 'Breaks') throw Object.assign(new Error('down'), { code: 'EDOWN' }); at.push(m.subject) }, log = console.error; console.error = () => {};
  try { await deliver(db, go); assert.equal((await deliver(db, go)), 0, 'waits before the next try'); for (let i = 0; i < 6; i++) { await db.q(`UPDATE emails SET tried_at=now()-interval '1 day'`); await deliver(db, go) } } finally { console.error = log }
  assert.deepEqual(at.sort(), ['News', 'Your sign-in code: 123456']); const l = await db.q(`SELECT * FROM emails ORDER BY id`); assert.deepEqual(l.map((x: any) => x.status), ['sent', 'sent', 'failed']); assert.equal(l[2].tries, 5); assert.equal(JSON.stringify(l).includes('123456'), false);
});
test('a backup can be put back into an empty database, with files and next numbers', async () => {
  const { backup, restore } = await import('../src/backup.ts'), { putFile, getFile } = await import('../src/files.ts'), { openDb: open } = await import('../src/db.ts');
  if (process.env.TEST_DATABASE_URL) return;
  const key = await putFile(db, 'proof', 'application/pdf', Buffer.from([0, 255, 10, 13, 92])), f = join(process.env.DATA_DIR!, 'b.gz'), count = await backup(db, f), empty = await open('', true);
  try {
    assert.deepEqual(await restore(empty, f), Object.fromEntries(Object.entries(count).filter(([, n]) => n))); assert.deepEqual([...(await getFile(empty, 'proof', key))!.data], [0, 255, 10, 13, 92]); assert.equal(await getFile(empty, 'photo', key), null, 'a proof is never served as a photo');
    for (const t of ['questions', 'users', 'consents']) assert.deepEqual(await empty.q(`SELECT * FROM ${t} ORDER BY id`), await db.q(`SELECT * FROM ${t} ORDER BY id`));
    await empty.q(`INSERT INTO users(email,name) VALUES('after@demo.test','After')`); await assert.rejects(restore(empty, f), /already has records/); assert.equal((await empty.q(`SELECT 1 FROM sessions`)).length, 0);
  } finally { await empty.close() }
});
test('old files on this computer move into the database', async () => {
  const { moveOldFiles, getFile } = await import('../src/files.ts'), k = 'a'.repeat(32), dir = join(process.env.DATA_DIR!, 'photos'); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, k), 'old photo');
  await db.q(`UPDATE users SET photo=$1 WHERE email='priya@demo.test'`, [k]); assert.equal(await moveOldFiles(db), 1); assert.equal((await getFile(db, 'photo', k))!.data.toString(), 'old photo'); assert.equal(existsSync(join(dir, k)), false);
});
test('the first admin can be made only once', async () => {
  const { firstAdmin } = await import('../src/admin.ts'); await assert.rejects(firstAdmin(db, 'x@demo.test', 'X'), /already an admin/); assert.equal(await db.one(`SELECT 1 FROM users WHERE email='x@demo.test'`), undefined);
});
test('fast pages: remembered answers change at once, and files are kept and packed', async () => {
  const read = () => db.kept.one(`SELECT name FROM chapters WHERE slug='national'`), was = (await read())!.name;
  await db.q(`UPDATE chapters SET name='Changed' WHERE slug='national'`); assert.equal((await read())!.name, 'Changed');
  await db.tx(async t => { await t.q(`UPDATE chapters SET name=$1 WHERE slug='national'`, [was]) }); assert.equal((await read())!.name, was);
  await assert.rejects(db.tx(async t => { await t.q(`UPDATE chapters SET name='No' WHERE slug='national'`); throw new Error('stop') })); assert.equal((await read())!.name, was);
  const row = (await read())!; row.name = 'Mine'; assert.equal((await read())!.name, was);
  const home = await app.inject({ url: '/', headers: { 'accept-encoding': 'br' } }); assert.equal(home.headers['content-encoding'], 'br');
  const plain = (await app.inject('/')).body, css = plain.match(/\/static\/site\.css\?v=\w+/)![0];
  assert.match(String((await app.inject(css)).headers['cache-control']), /immutable/);
  assert.doesNotMatch(String((await app.inject('/static/site.css')).headers['cache-control']), /immutable/);
  assert.equal((await app.inject('/static/none.css?v=1')).headers['cache-control'], 'no-store');
});

test('a dropped database connection never stops the site', async () => {
  const net = await import('node:net'), { openDb: open } = await import('../src/db.ts');
  const msg = (k: string, b = Buffer.alloc(0)) => { const n = Buffer.alloc(4); n.writeInt32BE(b.length + 4); return Buffer.concat([Buffer.from(k), n, b]) }, ready = msg('Z', Buffer.from('I'));
  let cut = 0;
  const srv = net.createServer(s => {
    let hello = false; s.on('error', () => {});
    s.on('data', (d: Buffer) => {
      if (!hello) { hello = true; s.write(Buffer.concat([msg('R', Buffer.alloc(4)), ready])); return }
      const sql = d.subarray(5).toString();
      if (sql.includes('CUT') && cut > 0) { cut--; s.destroy(); return }
      s.write(Buffer.concat([msg('C', Buffer.from('SELECT 0\0')), ready]));
    });
  });
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r));
  const far = await open(`postgresql://a:b@127.0.0.1:${(srv.address() as any).port}/x`), say = console.error; console.error = () => {};
  try {
    cut = 1; await assert.rejects(far.tx(t => t.q(`UPDATE x SET a='CUT'`)));
    cut = 1; assert.deepEqual(await far.q(`SELECT 'CUT'`), []);
    cut = 0; await far.tx(t => t.q(`UPDATE x SET a='CUT'`));
  } finally { console.error = say; await far.close(); srv.close() }
});

test('real events carry a photo that loads, and the office can change it', async () => {
  const p = new Person(), home = (await p.get('/')).body, band = home.slice(home.indexOf('<section class="evb'), home.indexOf('<section class="where"'));
  assert.doesNotMatch(band, /\[Sample\]|\[Venue to come\]/); assert.match(band, /Dignity at Exit/);
  for (const u of ['/', '/updates', '/leaders', '/join', '/gallery']) for (const [, src] of (await p.get(u)).body.matchAll(/<img src="([^"]+)"/g)) assert.equal((await p.get(src)).statusCode, 200, `${u} ${src}`);
  const e = await db.one(`SELECT id FROM posts WHERE title LIKE 'Dignity at Exit%'`), page = (await p.get('/events/' + e.id)).body;
  assert.match(page, /class="evpic"/); assert.match(page, /href="https:\/\/profcongress\.in\/\?p=11689"/);
  const day = await db.one(`SELECT id FROM posts WHERE title='Congress Foundation Day'`); assert.doesNotMatch((await p.get('/events/' + day.id)).body, /00:00/, 'no made-up time');
  assert.match(String((await p.post(`/office/post/${e.id}/photo`, { do: 'remove' })).headers.location), /signin/); assert.equal((await (await as('farhan')).send(`/office/post/${e.id}/photo`, { do: 'remove' })).statusCode, 403); assert.match((await (await as('kiran')).get('/office/post/' + e.id)).body, /AIPC may use this photo/);
  const kiran = await as('kiran'), url = `/office/post/${e.id}/photo`, sharp = (await import('sharp')).default, jpg = await sharp({ create: { width: 640, height: 360, channels: 3, background: '#214D3D' } }).jpeg().toBuffer();
  assert.match((await kiran.send(url, { do: 'save' }, jpg)).body, /Choose a photo and tick the box/);
  assert.equal((await kiran.send(url, { do: 'save', agreed: '1' }, jpg)).statusCode, 303);
  const src = (await p.get('/events/' + e.id)).body.match(/class="evpic" src="([^"]+)"/)![1]; assert.match(src, /^\/events\/\d+\/photo/); assert.equal((await p.get(src)).statusCode, 200);
  assert.equal((await kiran.send(url, { do: 'remove' })).statusCode, 303); assert.doesNotMatch((await p.get('/events/' + e.id)).body, /class="evpic"/);
});

test('the circles show Congress people by profession, and the removed lines stay away', async () => {
  const p = new Person(), home = (await p.get('/')).body;
  for (const x of ['Economists', 'Authors and journalists', 'Lawyers', 'Gopal Krishna Gokhale', 'Sarojini Naidu']) assert.ok(home.includes(x), x);
  assert.equal([...home.matchAll(/art\/face-/g)].length, 12); assert.doesNotMatch(home, /face-ambedkar|compare the two styles|Borders come from/);
  const leaders = (await p.get('/leaders')).body; assert.match(leaders, /class="lrole"/); assert.doesNotMatch(leaders, /shashitharoor\.in/);
});
test('chapters show their people with a photo and a role', async () => {
  const p = new Person(), at = async (u: string) => (await p.get(u)).body, st = await at('/chapters?state=Telangana'), hyd = await at('/chapters?state=Telangana&district=Hyderabad');
  for (const b of [st, hyd, await at('/chapters/hyderabad')]) { assert.match(b, /Pranneth Ramaswamy/); assert.match(b, /IT Expert/); assert.match(b, /people\/pranneth-ramaswamy\.webp/) }
  assert.match(st, /Chapter head/); assert.match(st, /action="\/chapters#map-teams"/); assert.doesNotMatch(await at('/chapters?state=Goa'), /Pranneth/);
  const old = await p.get('/demo'); assert.equal(old.statusCode, 301); assert.equal(old.headers.location, '/role-access');
});
