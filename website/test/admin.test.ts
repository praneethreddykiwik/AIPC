import test from 'node:test';
import assert from 'node:assert/strict';
import { Person, as, db, good, send, soon, status, upkeep } from './help.ts';
import { rules } from '../src/config.ts';
import { alike, redact } from '../src/assist.ts';
import { codeAt, stepNow } from '../src/second.ts';
import { due, sendReports } from '../src/reports.ts';
import { rights } from '../src/access.ts';

const secretText = 'My landlord Suresh wants me out. Call me on 98765 12345.';
const clear = () => db.q(`DELETE FROM emails`);
const mail = (to: string, like = '%') => db.q(`SELECT * FROM emails WHERE to_email=$1 AND subject LIKE $2 ORDER BY id`, [to, like]);

test('every private page is closed to visitors and to people without the right', async () => {
  const { ref } = await send(), pages: Record<string, string[]> = {
    '/admin': ['nisha', 'dev'], '/admin/threads': ['nisha', 'dev'], ['/admin/threads/' + ref]: ['nisha', 'dev'], '/admin/work': ['nisha', 'dev'], '/admin/accounts': ['nisha', 'dev'], '/admin/responses': ['nisha'], '/admin/members': ['nisha'], '/admin/mail': ['nisha', 'dev'], '/admin/openings': ['nisha'], '/admin/settings': ['nisha'],
    '/office/people': ['nisha', 'kiran'], '/office/access': ['nisha', 'kiran'], '/office/content': ['nisha', 'kiran'], '/office/chapters': ['nisha', 'kiran'], '/office/talks': ['nisha', 'kiran'], '/office/activity': ['nisha', 'kiran'], '/office/complaints': ['nisha', 'kiran', 'dev'], '/office/tickets': ['nisha', 'kiran', 'dev'],
    '/team/inbox': ['priya', 'sana'], '/team/similar': ['priya', 'sana'], '/team/answers': ['priya', 'sana', 'meera', 'arjun'], '/team/review': ['farhan'], '/team/verify': ['latha', 'imran'], '/members': ['ravi', 'sana', 'kiran', 'nisha', 'priya', 'meera', 'arjun', 'farhan', 'latha'],
  };
  const names = ['nisha', 'dev', 'kiran', 'priya', 'sana', 'meera', 'arjun', 'farhan', 'latha', 'imran', 'ravi', 'asha'], anon = new Person();
  for (const u of Object.keys(pages)) assert.match((await anon.get(u)).headers.location, /^\/signin/, u);
  for (const n of names) { const p = await as(n); for (const [u, ok] of Object.entries(pages)) assert.equal((await p.get(u)).statusCode, ok.includes(n) ? 200 : 403, `${n} ${u}`) }
});
test('every private action is refused without the right', async () => {
  const { ref } = await send(), asha = await as('asha'), dev = await as('dev'), kiran = await as('kiran'), before = await status(ref);
  for (const a of ['open', 'write', 'note', 'nudge', 'assign', 'move', 'close', 'reopen']) for (const p of [asha, kiran]) assert.equal((await p.post(`/admin/threads/${ref}/${a}`, { reason: 'I want to read this', body: 'A long enough message for this.', why: 'x' })).statusCode, 403, a);
  for (const [p, l] of [[asha, ['/admin/settings', '/admin/pauses', '/admin/accounts/1/pause', '/admin/mail/1', '/admin/openings/1', '/office/talks/1', '/office/guide/1/check', '/team/similar', '/office/people']], [dev, ['/admin/settings', '/admin/pauses', '/admin/accounts/1/pause', '/admin/accounts/1/out', '/admin/openings/1', '/office/people', '/office/guide/1/check']], [kiran, ['/admin/settings', '/admin/accounts/1/pause']]] as const) for (const u of l) assert.equal((await p.post(u, { reason: 'Test reason' })).statusCode, 403, u);
  assert.equal(await status(ref), before); assert.ok(Object.keys(rights).length > 15);
});
test('strong roles: only an admin gives them, never to oneself, always with an end', async () => {
  const kiran = await as('kiran'), nisha = await as('nisha'), asha = await as('asha'), g = (p: any, role: string, email: string, more = {}) => p.post('/office/people', { email, role, reason: 'Agreed in a meeting', ...more });
  for (const r of ['admin', 'support', 'office']) assert.equal((await g(kiran, r, 'asha@demo.test', { until: soon(30) })).statusCode, 403, r);
  assert.equal((await g(nisha, 'support', 'nisha@demo.test', { until: soon(30) })).statusCode, 400, 'not to yourself');
  assert.equal((await g(nisha, 'support', 'asha@demo.test', { until: '' })).statusCode, 400, 'an end date is needed'); assert.equal((await g(nisha, 'support', 'asha@demo.test', { until: soon(500) })).statusCode, 400, 'one year at most');
  assert.equal((await g(nisha, 'support', 'asha@demo.test', { until: soon(30) })).statusCode, 303); assert.equal((await asha.get('/admin')).statusCode, 200);
  const id = (await db.one(`SELECT id FROM grants WHERE user_id=$1 AND role='support' AND ended_at IS NULL`, [asha.id])).id;
  assert.equal((await kiran.post(`/office/people/${id}/remove`, { reason: 'x' })).statusCode, 403); await nisha.post(`/office/people/${id}/remove`, { reason: 'Finished' });
  assert.match((await asha.get('/admin')).headers.location, /signin/, 'signed out at once'); assert.equal((await (await as('asha')).get('/admin')).statusCode, 403);
  const own = (await db.one(`SELECT id FROM grants WHERE user_id=$1 AND role='admin'`, [nisha.id])).id; assert.equal((await nisha.post(`/office/people/${own}/remove`, { reason: 'x' })).statusCode, 400);
});
test('a thread stays closed until someone gives a reason, for one hour, and it is checked after', async () => {
  const s = await send(undefined, { body: secretText, email: 'quiet@demo.test', name: 'Lakshmi Prasad' }), dev = await as('dev'), nisha = await as('nisha'), u = '/admin/threads/' + s.ref, shut = (b: string) => { for (const x of ['landlord Suresh', '98765', 'quiet@demo.test', 'Lakshmi']) assert.ok(!b.includes(x), x) };
  shut((await dev.get(u)).body); shut((await dev.get('/admin/threads?show=all')).body); shut((await dev.get('/admin')).body);
  assert.match((await dev.get('/admin/threads?q=quiet@demo.test')).body, new RegExp(s.ref), 'found by the full email'); assert.doesNotMatch((await dev.get('/admin/threads?q=quiet')).body, new RegExp(s.ref), 'but not by part of it');
  assert.equal((await dev.post(u + '/open', { reason: 'short' })).statusCode, 400); assert.equal((await dev.post(u + '/open', { reason: 'The visitor called about this' })).statusCode, 303);
  assert.match((await dev.get(u)).body, /landlord Suresh[\s\S]*98765 12345/); assert.match((await dev.get(u)).body, /Lakshmi Prasad/); shut((await nisha.get(u)).body);
  assert.ok(await db.one(`SELECT 1 FROM audit WHERE action='opened private question' AND target=$1 AND reason LIKE 'The visitor called%'`, [s.ref]));
  const o = await db.one(`SELECT id FROM openings ORDER BY id DESC LIMIT 1`); assert.equal((await nisha.post('/admin/openings/' + o.id, { note: 'Fine' })).statusCode, 303); assert.equal((await nisha.post('/admin/openings/' + o.id)).statusCode, 409);
  await nisha.post(u + '/open', { reason: 'Checking a complaint' }); const n = await db.one(`SELECT id FROM openings ORDER BY id DESC LIMIT 1`); assert.equal((await nisha.post('/admin/openings/' + n.id)).statusCode, 409, 'never your own');
  await db.q(`UPDATE openings SET ends_at=now()-interval '1 minute'`); shut((await dev.get(u)).body);
});
test('the team never sees numbers or addresses typed into a question', async () => {
  const s = await send(undefined, { body: secretText + ' Or write to me@mail.test.' }), b = (await (await as('priya')).get('/team/inbox/' + s.ref)).body;
  assert.doesNotMatch(b.slice(b.indexOf('class="log')), /98765 12345|me@mail\.test/); assert.match(b, /\[phone hidden\]/);
});
test('support: the visitor asks for help, gets a reply, and the thread moves on', async () => {
  const s = await send(), dev = await as('dev'), priya = await as('priya'), arjun = await as('arjun'), u = '/admin/threads/' + s.ref; await clear();
  await s.p.post(`/questions/${s.ref}/support`, { body: 'I chose the wrong subject.' }); await s.p.post(`/questions/${s.ref}/support`, { body: 'Can you change it please?' });
  assert.equal((await mail('dev@demo.test')).length, 1, 'one email for one request'); assert.match((await dev.get('/admin/threads?show=help')).body, new RegExp(s.ref));
  await dev.post(u + '/write', { body: 'We have told the team. You do not need to do anything.' }); assert.match((await s.p.get('/questions/' + s.ref)).body, /A message from the support team[\s\S]*We have told the team/); assert.doesNotMatch((await dev.get('/admin/threads?show=help')).body, new RegExp(s.ref));
  await dev.post(u + '/note', { body: 'Visitor prefers mornings' }); assert.match((await priya.get('/team/inbox/' + s.ref)).body, /Visitor prefers mornings/); assert.doesNotMatch((await s.p.get('/questions/' + s.ref)).body, /prefers mornings/);
  await clear(); assert.equal((await dev.post(u + '/nudge')).statusCode, 303); assert.equal((await mail('priya@demo.test')).length, 1); assert.equal((await dev.post(u + '/nudge')).statusCode, 400, 'once an hour');
  assert.equal((await dev.post(u + '/assign', { expert: arjun.id })).statusCode, 303); assert.equal(await status(s.ref), 'assigned'); assert.equal((await dev.post(u + '/assign', { expert: dev.id })).statusCode, 400, 'support does not answer');
  const nat = await db.one(`SELECT id FROM chapters WHERE slug='national'`); assert.equal((await dev.post(u + '/move', { chapter: nat.id, why: 'Better there' })).statusCode, 303); assert.equal((await priya.get('/team/inbox/' + s.ref)).statusCode, 403); assert.equal((await arjun.get('/team/answers/' + s.ref)).statusCode, 403);
  assert.equal((await dev.post(u + '/close', { body: 'no' })).statusCode, 400); await dev.post(u + '/close', { body: 'This is a duplicate of your other question.' }); assert.equal(await status(s.ref), 'closed'); await dev.post(u + '/reopen', { why: 'Closed by mistake' }); assert.equal(await status(s.ref), 'new');
});
test('support cannot handle or open its own question', async () => {
  const dev = await as('dev'), s = await send(undefined, { email: 'dev@demo.test' });
  for (const [a, f] of [['open', { reason: 'This is my own question' }], ['write', { body: 'Hello to myself' }], ['close', { body: 'Closing my own question now.' }], ['move', { chapter: 5, why: 'x' }]] as const) assert.equal((await dev.post(`/admin/threads/${s.ref}/${a}`, f)).statusCode, 403, a);
});
test('pausing an account signs it out, returns its work, and brings the roles back later', async () => {
  const nisha = await as('nisha'), arjun = await as('arjun'), priya = await as('priya'), s = await send(); await priya.post(`/team/inbox/${s.ref}/delegate`, { expert: arjun.id });
  const u = '/admin/accounts/' + arjun.id; assert.equal((await nisha.post(u + '/pause')).statusCode, 400); assert.equal((await nisha.post(`/admin/accounts/${nisha.id}/pause`, { reason: 'Test this' })).statusCode, 400);
  await nisha.post(u + '/pause', { reason: 'Account was shared' }); assert.match((await arjun.get('/team/answers')).headers.location, /signin/); assert.equal(await status(s.ref), 'new'); assert.match((await (await as('arjun')).get('/account')).headers.location, /signin/);
  const p = new Person(); await clear(); await p.post('/signin', { email: 'arjun@demo.test' }); const code = (await mail('arjun@demo.test'))[0].subject.match(/\d{6}/)[0], r = await p.post('/signin/code', { code }); assert.equal(r.statusCode, 400); assert.match(r.body, /account is paused/);
  await nisha.post(u + '/resume', { reason: 'Solved now' }); assert.equal((await (await as('arjun')).get('/team/answers')).statusCode, 200);
});
test('settings and pauses work at once and are written down', async () => {
  const nisha = await as('nisha'), v = { hoursToAssign: 24, hoursToAnswer: 48, mostOpen: 15, sessionDays: 14, fee: 1000 }, anon = new Person();
  assert.equal((await nisha.post('/admin/settings', { ...v, fee: 1001, reason: 'x' })).statusCode, 400); assert.equal((await nisha.post('/admin/settings', { ...v, hoursToAssign: 0, reason: 'x' })).statusCode, 400);
  await nisha.post('/admin/settings', { ...v, fee: 1200, hoursToAssign: 12, reason: 'Board decision' }); assert.equal(rules.plans.quarter.amount, 150); assert.match((await anon.get('/join')).body, /₹1,200/); assert.doesNotMatch((await anon.get('/')).body, /₹1,000|\{fee\}/);
  const s = await send(), h = (+new Date((await db.one(`SELECT due_at FROM questions WHERE ref=$1`, [s.ref])).due_at) - Date.now()) / 36e5; assert.ok(h > 11.9 && h <= 12); assert.ok(await db.one(`SELECT 1 FROM audit WHERE action='changed setting' AND reason='Board decision'`));
  await nisha.post('/admin/settings', { ...v, reason: 'Back again' }); assert.equal(rules.fee, 1000);
  await nisha.post('/admin/pauses', { state: 'Telangana', subject: 'law', message: 'No law questions in Telangana this week.' }); const q = { subject: 'law', state: 'Telangana', district: 'Hyderabad', body: 'My landlord wants me to leave now.', name: 'T', email: 't@demo.test', phone: '9876543210', agree: '1' };
  const no = await anon.post('/ask', q); assert.equal(no.statusCode, 400); assert.match(no.body, /No law questions in Telangana this week/); assert.match(no.body, /My landlord wants me to leave now/, 'nothing typed is lost'); await send(undefined, { subject: 'work' });
  await nisha.post(`/admin/pauses/${(await db.one(`SELECT id FROM pauses`)).id}/end`); assert.equal((await anon.post('/ask', q)).statusCode, 303);
});
test('emails: failed ones can go again, and codes never show', async () => {
  const dev = await as('dev'); await db.q(`INSERT INTO emails(to_email,subject,body,status,tries) VALUES('someone@demo.test','Hello there','private words','failed',5),('someone@demo.test','Your sign-in code is 123456','x','failed',5)`);
  const b = (await dev.get('/admin/mail?tab=failed')).body; assert.match(b, /Hello there/); assert.doesNotMatch(b, /123456|private words|someone@/);
  const [a, code] = await db.q(`SELECT id FROM emails WHERE to_email='someone@demo.test' ORDER BY id`); assert.equal((await dev.post('/admin/mail/' + a.id)).statusCode, 303); assert.equal((await dev.post('/admin/mail/' + code.id)).statusCode, 409);
});
test('the second sign-in step: set up, each code once, and never sent to the page', async () => {
  const nisha = await as('nisha'), page = (await nisha.get('/account/safety')).body, secret = page.match(/class="key">([^<]+)</)![1].replace(/ /g, ''), key = page.match(/name="key" value="([^"]+)"/)![1], now = stepNow();
  assert.equal(codeAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082', 'the published example'); assert.equal((await nisha.post('/account/safety', { key, code: '000000' === codeAt(secret, now) ? '111111' : '000000' })).statusCode, 400);
  assert.equal((await nisha.post('/account/safety', { key, code: codeAt(secret, now) })).statusCode, 303); assert.equal((await nisha.get('/admin')).statusCode, 200);
  const again = await as('nisha'); assert.equal((await again.get('/admin')).headers.location, '/account/safety?next=%2Fadmin'); assert.equal((await again.post('/admin/pauses', { message: 'A long enough message' })).headers.location.split('?')[0], '/account/safety');
  assert.equal((await again.post('/account/safety', { code: codeAt(secret, now) })).statusCode, 400, 'a used code does not work again'); assert.equal((await again.post('/account/safety', { code: codeAt(secret, now + 1), next: '/admin' })).headers.location, '/admin'); assert.equal((await again.get('/admin')).statusCode, 200);
  const kept = (await db.one(`SELECT totp FROM users WHERE id=$1`, [nisha.id])).totp; assert.ok(kept && !kept.includes(secret)); const all = (await again.get('/account/download')).body; assert.ok(!all.includes(kept) && !all.includes('totp'));
  await db.q(`UPDATE users SET totp='' WHERE id=$1`, [nisha.id]);
});
test('an appeal goes to a different person', async () => {
  const asha = await as('asha'), latha = await as('latha'), imran = await as('imran'), pdf = Buffer.from('%PDF-1.4 sample'), last = async () => '/team/verify/' + (await db.one(`SELECT id FROM applications WHERE user_id=$1 ORDER BY id DESC LIMIT 1`, [asha.id])).id, all = { decision: 'approve', ck: ['0', '1', '2', '3'] };
  await asha.upload(pdf); await latha.post(await last(), { decision: 'reject', note: 'The name does not match' }); assert.equal((await asha.upload(pdf, { appeal: 'I changed my name last year' })).statusCode, 303);
  const u = await last(); assert.match((await imran.get(u)).body, /This is an appeal[\s\S]*The name does not match[\s\S]*I changed my name last year/); assert.equal((await latha.post(u, all)).statusCode, 403); assert.equal((await imran.post(u, all)).statusCode, 303);
});
test('a guide change waits for a second person while the old text stays', async () => {
  const kiran = await as('kiran'), nisha = await as('nisha'), anon = new Person(), g = await db.one(`SELECT * FROM guides WHERE slug LIKE 'what-to-check%'`), u = '/office/guide/' + g.id, v = { title: g.title, subject: g.subject, summary: g.summary, body: good + ' NEW WORDS', sources: g.sources, clean: '1', by: 'A. Checker', due: soon(90), do: 'publish' };
  await kiran.post(u, v); assert.doesNotMatch((await anon.get('/help/' + g.slug)).body, /NEW WORDS/); assert.equal((await kiran.post(u + '/check', { do: 'approve', ck: ['0', '1', '2'] })).statusCode, 403);
  assert.equal((await nisha.post(u + '/check', { do: 'approve', ck: ['0'] })).statusCode, 400); await nisha.post(u + '/check', { do: 'back', note: 'Add the source' }); assert.match((await kiran.get(u)).body, /Add the source/); assert.equal((await nisha.post(u + '/check', { do: 'approve', ck: ['0', '1', '2'] })).statusCode, 409);
  await kiran.post(u, v); await nisha.post(u + '/check', { do: 'approve', ck: ['0', '1', '2'] }); assert.match((await anon.get('/help/' + g.slug)).body, /NEW WORDS/);
});
test('private details are found, and ordinary words are left alone', () => {
  assert.equal(redact('Mail a.b@c.in or call +91 98765-43210. PAN ABCDE1234F, card 1234 5678 9012 3456.'), 'Mail [email hidden] or call [phone hidden]. PAN [PAN hidden], card [number hidden].');
  assert.equal(redact('My name is Priya Kumar and I live here', []), 'My name is [name hidden] and I live here'); assert.equal(redact('Lakshmi paid Rs 45000 in 2025. This is a problem.', ['Lakshmi Prasad']), '[name hidden] paid Rs 45000 in 2025. This is a problem.');
});
test('similar questions are found, and different ones are not', () => {
  const l = ['My landlord will not return my deposit after I moved out', 'Landlord is not returning deposit, I moved out last month', 'How do I register my shop for GST?', 'landlord refuses to return the deposit money', 'What is the notice period in my job?'].map((text, id) => ({ id, text }));
  assert.deepEqual(alike(l).map(g => g.map(x => x.id)), [[0, 1, 3]]); assert.deepEqual(alike([]), []);
});
test('a group: the head confirms, the expert writes once, and each person gets a checked answer of their own', async () => {
  const people = ['one', 'two', 'three'], qs: { p: Person; ref: string }[] = []; for (const n of people) qs.push(await send(undefined, { email: n + '@demo.test', district: 'Hyderabad', body: `My landlord will not return my deposit after I moved out. Case ${n}.` }));
  const priya = await as('priya'), arjun = await as('arjun'), farhan = await as('farhan'), meera = await as('meera'), refs = qs.map(q => q.ref), team = (await db.one(`SELECT c.slug FROM questions q JOIN chapters c ON c.id=q.chapter_id WHERE ref=$1`, [refs[0]])).slug; assert.equal(team, 'hyderabad');
  const seen = (await priya.get('/team/similar')).body; for (const r of refs) assert.ok(seen.includes(`value="${r}"`), r);
  assert.equal((await priya.post('/team/similar', { ref: [refs[0]], name: 'Deposit kept', expert: arjun.id })).statusCode, 400); assert.equal((await priya.post('/team/similar', { ref: refs, name: 'Deposit kept', expert: meera.id })).statusCode, 400, 'the expert must fit the subject');
  await clear(); assert.equal((await priya.post('/team/similar', { ref: refs, name: 'Deposit kept', expert: arjun.id })).statusCode, 303); assert.equal((await mail('arjun@demo.test')).length, 1, 'one email for the expert');
  assert.equal((await priya.post(`/team/similar/${refs[2]}/out`)).statusCode, 400, 'a reason is needed'); await priya.post(`/team/similar/${refs[2]}/out`, { why: 'This one is about a shop' });
  const id = (await db.one(`SELECT bundle_id FROM questions WHERE ref=$1`, [refs[0]])).bundle_id, u = '/team/together/' + id, ids = await db.q(`SELECT id,ref FROM questions WHERE bundle_id=$1 ORDER BY id`, [id]); assert.equal(ids.length, 2); assert.equal((await meera.get(u)).statusCode, 404);
  assert.equal((await arjun.post(u, { body: good, do: 'send', p: ['1'] })).statusCode, 400); assert.equal((await arjun.post(u, { body: good, sources: 'NALSA https://nalsa.gov.in', do: 'send', p: ['1', '2'], ['own_' + ids[0].id]: 'You moved out in May, so start today.' })).statusCode, 303);
  assert.equal(await status(refs[0]), 'review'); assert.equal((await db.q(`SELECT 1 FROM messages m JOIN questions q ON q.id=m.question_id WHERE q.ref=ANY($1) AND kind='answer'`, [refs])).length, 0, 'nothing is sent before the check');
  for (const r of refs.slice(0, 2)) assert.equal((await farhan.post('/team/review/' + r, { ck: ['0', '1', '2', '3', '4', '5'], do: 'approve' })).statusCode, 303);
  const a = (await qs[0].p.get('/questions/' + refs[0])).body, b = (await qs[1].p.get('/questions/' + refs[1])).body; assert.match(a, /You moved out in May/); assert.doesNotMatch(b, /You moved out in May/); assert.match(b, /Read your agreement first/); assert.equal((await qs[1].p.get('/questions/' + refs[0])).statusCode, 404); assert.equal(await status(refs[2]), 'assigned');
});
test('a starting point must be changed before it can be sent', async () => {
  const s = await send(undefined, { body: 'My landlord will not return my deposit. What can I do?' }), priya = await as('priya'), arjun = await as('arjun'); await priya.post(`/team/inbox/${s.ref}/delegate`, { expert: arjun.id });
  const r = await arjun.post('/team/answers/' + s.ref, { body: '', do: 'start' }), text = r.body.match(/<textarea id="ab"[^>]*>([\s\S]*?)<\/textarea>/)![1]; assert.match(text, /^\[Starting point/); assert.equal((await arjun.post('/team/answers/' + s.ref, { body: text, p: ['1', '2'], do: 'send' })).statusCode, 400); assert.equal(await status(s.ref), 'assigned');
});
test('a full expert gets no more questions', async () => {
  const s = await send(), priya = await as('priya'), arjun = await as('arjun'), was = rules.mostOpen; rules.mostOpen = 1; const t = await send();
  try { const n = (await db.one(`SELECT count(*)::int n FROM questions WHERE expert_id=$1 AND status IN('assigned','waiting')`, [arjun.id])).n; if (!n) await priya.post(`/team/inbox/${s.ref}/delegate`, { expert: arjun.id }); const r = await priya.post(`/team/inbox/${t.ref}/delegate`, { expert: arjun.id }); assert.equal(r.statusCode, 400); assert.match(r.body, /already has/) } finally { rules.mostOpen = was }
});
test('member discussions: members only, no private details, reports, and appeals to someone else', async () => {
  const ravi = await as('ravi'), sana = await as('sana'), kiran = await as('kiran'), nisha = await as('nisha'), post = { title: 'How do you price small jobs?', subject: 'business', body: 'I would like to hear how others do this for new customers.' };
  assert.equal((await ravi.post('/members/new', { ...post, body: 'Call my client on 9876543210 to ask him.' })).statusCode, 400); const u = (await ravi.post('/members/new', post)).headers.location.split('?')[0], id = Number(u.split('/').pop());
  await sana.post(u, { body: 'I start from my hours.' }); const reply = (await db.one(`SELECT id FROM talks WHERE parent_id=$1`, [id])).id; assert.match((await ravi.get('/members?q=hours')).body, /price small jobs/, 'search reads replies too');
  await ravi.post(u + '/report', { post: reply, why: 'This looks like selling' }); assert.match((await kiran.get('/office/talks')).body, /This looks like selling/); assert.equal((await kiran.post('/office/talks/' + reply, { do: 'hide' })).statusCode, 400);
  await kiran.post('/office/talks/' + reply, { do: 'hide', why: 'It is selling' }); assert.doesNotMatch((await ravi.get(u)).body, /start from my hours/); assert.match((await sana.get(u)).body, /It is selling/);
  assert.equal((await ravi.post(u + '/appeal', { post: reply, why: 'Not my post to appeal' })).statusCode, 409); await sana.post(u + '/appeal', { post: reply, why: 'I sell nothing at all' }); assert.equal((await kiran.post('/office/talks/' + reply, { do: 'restore' })).statusCode, 403, 'not the same person'); await nisha.post('/office/talks/' + reply, { do: 'restore' }); assert.match((await ravi.get(u)).body, /start from my hours/);
  assert.equal((await ravi.post(u + '/delete', { post: reply })).statusCode, 403); const other = await db.one(`SELECT id FROM talks WHERE parent_id IS NULL AND id<>$1 LIMIT 1`, [id]); assert.equal((await ravi.post(`/members/${other.id}/delete`, { post: id })).statusCode, 403, 'the address and the post must match');
});
test('mandal chapters come first when the visitor names the mandal', async () => {
  const kiran = await as('kiran'); await kiran.post('/office/chapters', { name: 'Shaikpet', level: 'mandal', state: 'Telangana', district: 'Hyderabad', mandal: 'Shaikpet' }); const ch = await db.one(`SELECT id FROM chapters WHERE level='mandal'`); await kiran.post('/office/people', { email: 'latha@demo.test', role: 'head', chapter: ch.id, reason: 'Test' });
  const at = async (o: any) => (await db.one(`SELECT c.level FROM questions q JOIN chapters c ON c.id=q.chapter_id WHERE ref=$1`, [(await send(undefined, o)).ref])).level; assert.equal(await at({ mandal: 'shaikpet' }), 'mandal'); assert.equal(await at({ mandal: 'Elsewhere' }), 'district'); assert.equal(await at({}), 'district');
});
test('reports arrive once, on the right day, without private words', async () => {
  const monday = new Date('2026-12-28T04:00:00Z'), priya = await as('priya'); assert.equal(due('weekly', monday), 'report-weekly-2026-12-28'); assert.equal(due('weekly', new Date('2026-12-28T01:00:00Z')), ''); assert.equal(due('weekly', new Date('2026-12-29T04:00:00Z')), ''); assert.ok(due('monthly', new Date('2027-01-01T04:00:00Z')));
  await priya.post('/team/reports', { every: 'weekly' }); await clear(); await sendReports(db, monday); await sendReports(db, monday); const m = await mail('priya@demo.test'); assert.equal(m.length, 1); assert.match(m[0].body, /Received: \d+/); assert.doesNotMatch(m[0].body, /landlord|DEMO-/);
});
test('WhatsApp notices: only when asked for, and they say nothing private', async () => {
  const asha = await as('asha'); await asha.post('/account/messages/choices', { whatsapp: '1' }); await send(undefined, { email: 'asha@demo.test' }); const l = await db.q(`SELECT * FROM alerts`); assert.ok(l.length >= 1 && l.every((x: any) => x.user_id === asha.id)); assert.doesNotMatch(l[0].body, /DEMO-|question|landlord/i);
  await asha.post('/account/messages/choices', {}); await send(undefined, { email: 'asha@demo.test' }); assert.equal((await db.q(`SELECT 1 FROM alerts`)).length, l.length);
});
test('schemes link only to official websites, and professions open', async () => {
  const p = new Person(), b = (await p.get('/schemes')).body, l = [...b.slice(b.indexOf('<main'), b.indexOf('<footer')).matchAll(/href="(https:[^"]+)"/g)].map(x => x[1]); assert.ok(l.length >= 8 && l.every(u => /\.gov\.in(\/|$)/.test(u)), l.join()); for (const u of ['/professions', '/professions/skilled-worker', '/schemes?who=job', '/schemes?q=pension']) assert.equal((await p.get(u)).statusCode, 200, u); assert.equal((await p.get('/professions/nobody')).statusCode, 404);
});
test('an ended role stops by itself and the office is told', async () => {
  const dev = await as('dev'); await clear(); await db.q(`UPDATE grants SET expires_at=now()-interval '1 minute' WHERE user_id=$1`, [dev.id]); assert.equal((await (await as('dev')).get('/admin')).statusCode, 403); await upkeep(db); assert.equal((await mail('nisha@demo.test', 'Approval ended%')).length, 1);
});
