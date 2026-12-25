import test from 'node:test';
import assert from 'node:assert/strict';
import { as, db, Person, send, soon } from './help.ts';

const { remindEvents } = await import('../src/pages/civic.ts');
const ok = (r: any) => assert.equal(r.statusCode, 303, r.body.match(/role="alert">([^<]*)/)?.[1] ?? String(r.statusCode));
const no = (r: any, code = 400) => assert.equal(r.statusCode, code, r.body.match(/role="alert">([^<]*)/)?.[1] ?? '');
const signIn = async (email: string) => { const p = new Person(); await p.post('/signin', { email }); const m = await db.one(`SELECT body FROM emails WHERE to_email=$1 AND body ~ '\\d{6}' ORDER BY id DESC LIMIT 1`, [email]); await p.post('/signin/code', { code: m.body.match(/\b\d{6}\b/)[0] }); return Object.assign(p, { id: (await db.one(`SELECT id FROM users WHERE email=$1`, [email])).id }) };

test('roles: an invitation starts only when the right person accepts it', async () => {
  const nisha = await as('nisha'), kiran = await as('kiran'), asha = await as('asha'), f = { email: 'newhelper@demo.test', role: 'support', until: soon(200), reason: 'Agreed by the office' };
  no(await kiran.post('/office/people', f), 403); no(await asha.post('/office/people', f), 403); ok(await nisha.post('/office/people', f));
  const r = await db.one(`SELECT * FROM role_asks WHERE email=$1`, [f.email]); assert.equal(await db.one(`SELECT 1 FROM users WHERE email=$1`, [f.email]) ?? null, null, 'no account is made for them');
  no(await asha.post('/account/roles/' + r.id, { do: 'yes' })); assert.equal((await db.one(`SELECT status FROM role_asks WHERE id=$1`, [r.id])).status, 'open');
  const p = await signIn(f.email); assert.match((await p.get('/account')).body, /You are invited to join the team/); no(await p.get('/admin'), 403);
  ok(await p.post('/account/roles/' + r.id, { do: 'yes' })); assert.equal((await db.one(`SELECT count(*)::int n FROM live_grants WHERE user_id=$1 AND role='support'`, [p.id])).n, 1); no(await p.post('/account/roles/' + r.id, { do: 'yes' }));
  // The invitation is worth nothing when the person who sent it has lost the right.
  ok(await nisha.post('/office/people', { ...f, email: 'later@demo.test' })); const l = await db.one(`SELECT id FROM role_asks WHERE email='later@demo.test'`), q = await signIn('later@demo.test'); await db.q(`UPDATE grants SET ended_at=now() WHERE user_id=$1 AND role='admin'`, [nisha.id]);
  no(await q.post('/account/roles/' + l.id, { do: 'yes' })); await db.q(`UPDATE grants SET ended_at=NULL WHERE user_id=$1 AND role='admin'`, [nisha.id]);
});
test('roles: anyone may ask for a team role, never a strong one, and a colleague decides', async () => {
  const asha = await as('asha'), kiran = await as('kiran'), f = { role: 'reviewer', why: 'I have checked legal papers for ten years.' };
  for (const role of ['admin', 'office', 'support', 'finance', 'nonsense']) no(await asha.post('/account/roles', { ...f, role }));
  ok(await asha.post('/account/roles', f)); const r = await db.one(`SELECT id FROM role_asks WHERE email='asha@demo.test' AND status='open'`); no(await asha.post('/office/roles/' + r.id, { do: 'yes', reason: 'Me please' }), 403);
  assert.match((await kiran.get('/office/people')).body, /People who asked for a role/); ok(await kiran.post('/office/roles/' + r.id, { do: 'yes', reason: 'Checked the papers' })); assert.ok(await db.one(`SELECT 1 FROM live_grants WHERE user_id=$1 AND role='reviewer'`, [asha.id]));
  no(await kiran.post('/office/roles/' + r.id, { do: 'yes', reason: 'Checked again' }), 409); await db.q(`UPDATE grants SET ended_at=now() WHERE user_id=$1 AND role='reviewer'`, [asha.id]);
});
test('members can answer a shared question, and the name never shows', async () => {
  const asha = await as('asha'), priya = await as('priya'), kiran = await as('kiran'), { ref } = await send(asha, { email: 'asha@demo.test', name: 'Zubeda Unique', body: 'My employer has not paid my last salary for two months.', subject: 'work', private: '1' }), at = `/questions/${ref}/members`, f = { title: 'Last salary not paid', text: 'My employer has not paid my last salary for two months. What worked for you?', agree: '1' };
  no(await new Person().post(at, f), 404); no(await priya.post(at, f), 404); no(await asha.post(at, { ...f, agree: '' })); no(await asha.post(at, { ...f, text: f.text + ' Call 9876543210' })); no(await asha.post(at, { ...f, text: f.text + ' I am Zubeda Unique' }));
  ok(await asha.post(at, f)); no(await asha.post(at, f)); const t = await db.one(`SELECT t.id FROM talks t JOIN questions q ON q.id=t.question_id WHERE q.ref=$1`, [ref]); no(await asha.get('/members'), 403);
  const page = (await priya.get('/members/' + t.id)).body; assert.match(page, /The person who asked/); for (const x of ['Zubeda', 'Asha', 'asha@demo.test', ref]) assert.ok(!page.includes(x), x + ' is hidden');
  assert.match((await priya.get('/members?ask=1')).body, /Last salary not paid/); ok(await priya.post('/members/' + t.id, { body: 'I sent a written request to the owner. It was paid in a week.' }));
  assert.match((await asha.get('/questions/' + ref)).body, /It was paid in a week/); const mail = await db.one(`SELECT * FROM emails WHERE to_email='asha@demo.test' ORDER BY id DESC LIMIT 1`); assert.match(JSON.stringify(mail), new RegExp('/q/' + ref));
  ok(await asha.post(at + '/reply', { body: 'Thank you. I will write today.' })); assert.ok(!(await priya.get('/members/' + t.id)).body.includes('Asha')); assert.ok(!(await kiran.get('/office/talks')).body.includes('Zubeda'));
  ok(await asha.post(at + '/stop')); const after = (await priya.get('/members/' + t.id)).body; assert.ok(!after.includes('What worked for you') && !after.includes('I will write today')); assert.match((await asha.get('/questions/' + ref)).body, /It was paid in a week/);
  const u = await send(asha, { email: 'asha@demo.test', body: 'My husband hits me and I am afraid tonight.', safe: '1', private: '1' }); no(await asha.post(`/questions/${u.ref}/members`, { ...f, text: 'My husband hits me and I am afraid tonight.' }));
});
test('mentoring: approved first, places hold, and only the two people can read it', async () => {
  const priya = await as('priya'), sana = await as('sana'), asha = await as('asha'), kiran = await as('kiran'), nisha = await as('nisha'), goal = 'I want to lead a small team well.';
  no(await asha.get('/mentors'), 403); no(await asha.post('/mentors/ask/' + sana.id, { goal }), 403);
  ok(await priya.post('/mentors', { subject: 'business', about: 'I can help with prices, first customers and records.', places: 1 })); no(await kiran.post('/office/mentors/' + priya.id, { do: 'no', note: '' })); assert.ok(!(await sana.get('/mentors')).body.includes('prices, first customers')); ok(await kiran.post('/office/mentors/' + priya.id, { do: 'yes' })); assert.ok((await sana.get('/mentors')).body.includes('prices, first customers'));
  ok(await priya.post('/mentors/ask/' + sana.id, { goal })); no(await priya.post('/mentors/ask/' + sana.id, { goal })); no(await priya.post('/mentors/ask/' + priya.id, { goal }));
  const { id } = await db.one(`SELECT id FROM pairs WHERE learner_id=$1 ORDER BY id DESC LIMIT 1`, [priya.id]), at = '/mentors/pair/' + id; no(await priya.post(at, { do: 'yes' })); no(await priya.post(at, { do: 'say', body: 'Hello' }));
  await db.q(`UPDATE mentors SET places=1 WHERE user_id=$1`, [sana.id]); ok(await sana.post(at, { do: 'yes' })); no(await sana.post(at, { do: 'say', body: 'Call me on 9876543210' })); ok(await sana.post(at, { do: 'say', body: 'What did you try last week?' }));
  for (const x of [nisha, kiran, asha]) no(await x.get(at), 404); assert.match((await priya.get(at)).body, /What did you try last week/); ok(await priya.post(at, { do: 'end' })); no(await sana.post(at, { do: 'say', body: 'Hello again' }));
});
test('lessons: a second person approves, and a change takes the lesson down', async () => {
  const kiran = await as('kiran'), nisha = await as('nisha'), asha = await as('asha'), f = { topic: 'policy', title: 'How a budget is read', summary: 'Three numbers to look for.', minutes: 5, body: 'A budget shows what comes in and what goes out. '.repeat(4) };
  no(await asha.get('/office/lessons'), 403); ok(await kiran.post('/office/lessons/new', f)); const { id } = await db.one(`SELECT id FROM lessons WHERE title=$1`, [f.title]), anon = new Person();
  no(await anon.get('/learn/' + id), 404); no(await kiran.post(`/office/lessons/${id}/check`, { do: 'yes' }), 403); ok(await nisha.post(`/office/lessons/${id}/check`, { do: 'yes' })); assert.equal((await anon.get('/learn/' + id)).statusCode, 200);
  ok(await asha.post('/learn/' + id)); ok(await asha.post('/learn/' + id)); assert.equal((await db.one(`SELECT count(*)::int n FROM learned WHERE lesson_id=$1`, [id])).n, 1); ok(await nisha.post('/office/lessons/' + id, f)); no(await anon.get('/learn/' + id), 404); no(await nisha.post(`/office/lessons/${id}/check`, { do: 'yes' }), 403);
});
test('events: places never run over, and the next person moves up', async () => {
  const kiran = await as('kiran'), [a, b, c] = [await as('asha'), await as('priya'), await as('sana')]; ok(await kiran.post('/office/post/new', { kind: 'event', title: 'Small room', body: 'A talk for a few people.', place: 'Hyderabad', at: soon(9) + 'T10:00', signup: '1', places: 2, do: 'publish' }));
  const { id } = await db.one(`SELECT id FROM posts WHERE title='Small room'`), at = '/events/' + id, going = async () => (await db.q(`SELECT user_id FROM signups WHERE post_id=$1 AND status='going' ORDER BY id`, [id])).map((x: any) => x.user_id);
  assert.match((await new Person().post(at + '/join')).headers.location, /^\/signin/); await Promise.all([a, b, c].map(p => p.post(at + '/join', { needs: '' }))); assert.equal((await going()).length, 2); const wait = await db.one(`SELECT user_id FROM signups WHERE post_id=$1 AND status='waiting'`, [id]), first = [a, b, c].find(p => p.id !== wait.user_id)!;
  ok(await first.post(at + '/leave')); assert.ok((await going()).includes(wait.user_id)); assert.equal((await going()).length, 2); no(await a.get('/office/events/' + id), 403); no(await kiran.post(`/office/events/${id}/came`, { who: 1, came: 'yes' }), 409);
  const n = (await db.one(`SELECT count(*)::int n FROM emails WHERE subject LIKE 'New time or place: Small room'`)).n; ok(await kiran.post('/office/post/' + id, { kind: 'event', title: 'Small room', body: 'A talk for a few people.', place: 'Warangal', at: soon(9) + 'T10:00', signup: '1', places: 2, do: 'publish' })); assert.equal((await db.one(`SELECT count(*)::int n FROM emails WHERE subject LIKE 'New time or place: Small room'`)).n, n + 2);
  await db.q(`UPDATE posts SET starts_at=now()+interval '5 hours' WHERE id=$1`, [id]); await db.q(`UPDATE signups SET created_at=now()-interval '2 days' WHERE post_id=$1`, [id]); const mails = async () => (await db.one(`SELECT count(*)::int n FROM emails WHERE subject='Coming up soon: Small room'`)).n; await remindEvents(db); await remindEvents(db); assert.equal(await mails(), 2, 'one reminder each');
});
test('policy: evidence is checked, interests are shown, and two people agree the summary', async () => {
  const priya = await as('priya'), asha = await as('asha'), kiran = await as('kiran'), nisha = await as('nisha'), t = { title: 'Shop licences', question: 'Which step takes the longest?', background: 'Shops need a licence. People disagree about how often it should be renewed.', sources: 'Labour Ministry https://labour.gov.in', closes: soon(30), do: 'open' };
  no(await kiran.post('/office/policy/new', { ...t, sources: 'none' })); ok(await kiran.post('/office/policy/new', t)); const { id } = await db.one(`SELECT id FROM policies WHERE title=$1`, [t.title]), f = { body: 'My clients wait most for the building paper. Three in four had to come back with a second copy.', interest: 'I am paid by shop owners.' };
  no(await asha.post('/policy/' + id, f), 403); no(await priya.post('/policy/' + id, { ...f, interest: '' })); ok(await priya.post('/policy/' + id, f)); no(await priya.post('/policy/' + id, f)); const e = await db.one(`SELECT id FROM evidence WHERE policy_id=$1`, [id]), anon = new Person(); assert.ok(!(await anon.get('/policy/' + id)).body.includes('building paper'));
  ok(await kiran.post('/office/evidence/' + e.id, { do: 'show' })); const b = (await anon.get('/policy/' + id)).body; assert.match(b, /building paper/); assert.match(b, /paid by shop owners/);
  ok(await kiran.post(`/office/policy/${id}/summary`, { do: 'save', summary: 'The building paper is the slowest step for most people who wrote.' })); no(await kiran.post(`/office/policy/${id}/summary`, { do: 'approve' }), 403); assert.ok(!(await anon.get('/policy/' + id)).body.includes('slowest step')); ok(await nisha.post(`/office/policy/${id}/summary`, { do: 'approve' })); assert.match((await anon.get('/policy/' + id)).body, /slowest step/);
  no(await kiran.post(`/office/policy/${id}/outcome`, { outcome: 'The rule was changed.', link: 'javascript:alert(1)' })); await db.q(`UPDATE policies SET closes_at=now()-interval '1 minute' WHERE id=$1`, [id]); no(await (await as('sana')).post('/policy/' + id, f)); no(await priya.post(`/policy/${id}/back`), 409);
});
test('outside help: two people check it, links are safe, and an old check hides it', async () => {
  const kiran = await as('kiran'), nisha = await as('nisha'), anon = new Person(), f = { name: 'Test Clinic', kind: 'free', subject: 'law', what: 'Advice in the evening.', cost: 'Free', url: 'https://example.org', conflict: 'None that we know of', checked: 'Called them', due: soon(90) };
  for (const url of ['javascript:alert(1)', 'http://example.org']) no(await kiran.post('/office/providers/new', { ...f, url })); ok(await kiran.post('/office/providers/new', f)); const { id } = await db.one(`SELECT id FROM providers WHERE name='Test Clinic'`), seen = async () => (await anon.get('/outside-help?x=' + Math.random())).body.includes('Test Clinic');
  no(await kiran.post(`/office/providers/${id}/check`, { sure: '1' }), 403); assert.equal(await seen(), false); ok(await nisha.post(`/office/providers/${id}/check`, { sure: '1' })); assert.equal(await seen(), true); await db.q(`UPDATE providers SET review_due=now()-interval '1 day' WHERE id=$1`, [id]); await nisha.post(`/office/providers/${id}/off`, { why: '' }); assert.equal((await db.q(`SELECT 1 FROM providers WHERE id=$1 AND status='live' AND review_due>now()`, [id])).length, 0);
});
test('companies: listed only after a yes, and they get no role', async () => {
  const priya = await as('priya'), kiran = await as('kiran'), anon = new Person(), f = { name: 'Honest Rooms', reg: 'U12345TG2020', job: 'Owner', kind: 'venue', offer: 'A meeting room for two help days.', agree: '1' };
  no(await priya.post('/account/company', { ...f, agree: '' })); ok(await priya.post('/account/company', f)); no(await priya.post('/account/company', f)); const { id } = await db.one(`SELECT id FROM companies WHERE name='Honest Rooms'`), n = (await db.one(`SELECT count(*)::int n FROM live_grants WHERE user_id=$1`, [priya.id])).n;
  no(await priya.post('/office/companies/' + id, { do: 'yes' }), 403); no(await kiran.post('/office/companies/' + id, { do: 'yes', public: '', until: soon(90) })); ok(await kiran.post('/office/companies/' + id, { do: 'yes', public: 'A meeting room', until: soon(90) })); assert.match((await anon.get('/companies')).body, /Honest Rooms/); assert.equal((await db.one(`SELECT count(*)::int n FROM live_grants WHERE user_id=$1`, [priya.id])).n, n); assert.ok(!(await anon.get('/companies')).body.includes('U12345'));
});
test('finance: one person asks, another agrees, and finance never sees a question', async () => {
  const anita = await as('anita'), nisha = await as('nisha'), kiran = await as('kiran'), { ref } = await send(), pay = await db.one(`SELECT id FROM payments WHERE paid_at IS NOT NULL AND matched_at IS NULL ORDER BY id LIMIT 1`), at = '/office/finance/' + pay.id;
  for (const u of ['/team/inbox', '/admin', '/office/people', '/team/national']) no(await anita.get(u), 403); assert.notEqual((await anita.get('/questions/' + ref)).statusCode, 200); no(await kiran.get('/office/finance'), 403); no(await nisha.post(at + '/match', { ref: 'UTR 77' }), 403);
  no(await anita.post(at + '/refund', { reason: 'Paid twice' })); ok(await anita.post(at + '/match', { ref: 'UTR 7777' })); const other = await db.one(`SELECT id FROM payments WHERE paid_at IS NOT NULL AND matched_at IS NULL LIMIT 1`); if (other) no(await anita.post(`/office/finance/${other.id}/match`, { ref: 'utr 7777' }));
  ok(await anita.post(at + '/refund', { reason: 'Paid twice' })); no(await anita.post(at + '/refund', { reason: 'Paid twice' })); const r = await db.one(`SELECT id FROM refunds WHERE payment_id=$1`, [pay.id]); no(await anita.post('/office/finance/refund/' + r.id, { do: 'yes' }), 403); ok(await nisha.post('/office/finance/refund/' + r.id, { do: 'yes' })); no(await nisha.post('/office/finance/refund/' + r.id, { do: 'yes' }), 409); assert.match((await anita.get('/office/finance/payments.csv')).body, /UTR 7777/);
});
test('national results: totals only, and small groups stay hidden', async () => {
  const nisha = await as('nisha'), ravi = await as('ravi'), kiran = await as('kiran'); no(await kiran.get('/team/national'), 403); for (const p of [nisha, ravi]) { const b = (await p.get('/team/national?days=365')).body; assert.match(b, /Fewer than 5/); assert.ok(!/DEMO-\d{4}|Priya|@demo/.test(b)) }
});
test('closing an account also clears the new parts', async () => {
  const p = await signIn('leaver@demo.test'); ok(await p.post('/account/roles', { role: 'reviewer', why: 'I would like to help on weekends.' })); await db.q(`INSERT INTO mentors(user_id,subject,about,places) VALUES($1,'law','x',1)`, [p.id]); const e = await db.one(`SELECT id FROM posts WHERE signup AND starts_at>now() LIMIT 1`); await p.post(`/events/${e.id}/join`); const { ref } = await send(p, { email: 'leaver@demo.test', private: '1' }); ok(await p.post(`/questions/${ref}/members`, { title: 'A question to close', text: 'Has anyone moved home at short notice before?', agree: '1' }));
  assert.match((await p.get('/account/privacy')).body, /close/i); const form = (await p.get('/account/privacy')).body.match(/action="([^"]*close[^"]*)"/)?.[1] ?? '/account/close', r = await p.post(form, { confirm: 'close', agree: '1', sure: '1', email: 'leaver@demo.test' }); ok(r);
  for (const [t, w] of [['role_asks', `email='leaver@demo.test'`], ['mentors', `user_id=${p.id}`], ['signups', `user_id=${p.id}`]]) assert.equal((await db.q(`SELECT 1 FROM ${t} WHERE ${w}`)).length, 0, t); assert.ok(!(await (await as('priya')).get('/members')).body.includes('A question to close'));
});
test('words that mean danger are noticed, and ordinary ones are not', async () => {
  const { soundsUrgent } = await import('../src/questions.ts'); for (const x of ['My husband hits me', 'They beat my sister every night', 'He is threatening to kill me', 'I want to end my life']) assert.equal(soundsUrgent(x), true, x); for (const x of ['The rent hits hard this month', 'How do I beat the deadline for my tax return?', 'My employer has not paid me']) assert.equal(soundsUrgent(x), false, x);
});
test('the site starts again on a database that already has every kind of role', async () => {
  const { schema } = await import('../src/db.ts'), roles = (await db.q(`SELECT DISTINCT role FROM grants`)).map((x: any) => x.role); for (const r of ['admin', 'finance', 'head', 'expert', 'reviewer', 'verifier', 'office', 'support', 'leader']) assert.ok(roles.includes(r), r); await db.exec(schema); await db.exec(schema);
});
