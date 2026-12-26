import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { as, db, Person } from './help.ts';

const post = { room: 'work', title: 'How do you ask for a pay rise?', body: 'I have worked here for three years and never asked. What did you say, and when?' };
const start = async (p: any, over = {}) => { const r = await p.post('/community/new', { ...post, handle: 'Quiet River', ...over }); assert.equal(r.statusCode, 303, r.body.match(/role="alert">([^<]*)/)?.[1]); return Number(r.headers.location.match(/community\/(\d+)/)[1]) };
const last = async () => (await db.one(`SELECT max(id) id FROM talks`)).id as number;

test('community: everyone reads, any signed-in person writes, and only the chosen name shows', async () => {
  const anon = new Person(), asha = await as('asha'); await db.q(`UPDATE users SET handle='' WHERE id=$1`, [asha.id]);
  assert.equal((await anon.get('/community')).statusCode, 200); for (const u of ['/', '/community', '/updates', '/policy', '/companies', '/learn']) assert.doesNotMatch((await anon.get(u)).body.replace(/<[^>]*>/g, ''), /\[Sample\]/, u); assert.match((await anon.get('/community')).body, /Returning to work after a long break/); assert.doesNotMatch((await anon.get('/updates')).body, /We are starting with Telangana/, 'made-up news is not listed'); assert.match((await anon.get('/community/new')).headers.location, /signin\?next=%2Fcommunity%2Fnew/); assert.equal((await anon.post('/community/new', post)).statusCode, 303);
  assert.equal((await db.one(`SELECT count(*)::int n FROM talks WHERE title=$1`, [post.title])).n, 0);
  assert.equal((await asha.post('/community/new', post)).statusCode, 400, 'a name is needed first');
  const id = await start(asha), page = (await anon.get('/community/' + id)).body;
  assert.match(page, /Quiet River/); assert.doesNotMatch(page, /Asha R|asha@demo|class="bdg"/); assert.match((await anon.get('/community?q=rise')).body, /pay rise/); assert.doesNotMatch((await anon.get('/community?room=law')).body, /pay rise/);
  for (let handle of ['AIPC Office', 'The Chairman', 'Kiran S.', 'x', 'quiet river']) { const farhan = await as('farhan'); if (handle === 'Kiran S.') handle = (await db.one(`SELECT name FROM users WHERE email='kiran@demo.test'`)).name; assert.equal((await farhan.post('/community/name', { handle })).statusCode, 400, handle) }
});

test('community: replies nest, and stay inside their own conversation', async () => {
  const asha = await as('asha'), sana = await as('sana'), dev = await as('dev'), ravi = await as('ravi'), id = await start(asha, { title: 'Nesting works as expected', body: 'A message to test how replies sit under each other.' }), u = '/community/' + id;
  await sana.post(u, { body: 'First reply here.' }); const a = await last(); await ravi.post(u, { body: 'An answer to the reply.', to: a }); const b = await last();
  assert.deepEqual(await db.one(`SELECT parent_id,reply_to,open FROM talks WHERE id=$1`, [b]), { parent_id: id, reply_to: a, open: true });
  assert.match((await new Person().get(u)).body, new RegExp(`id="p${a}"[\\s\\S]*class="kids"[\\s\\S]*id="p${b}"`));
  const other = (await db.one(`SELECT id FROM talks WHERE parent_id IS NOT NULL AND parent_id<>$1 AND open LIMIT 1`, [id])).id; assert.equal((await sana.post(u, { body: 'Wrong place for this.', to: other })).statusCode, 409);
  assert.equal((await db.one(`SELECT count(*)::int n FROM emails WHERE to_email='sana@demo.test' AND body LIKE '%Nesting works%'`)).n, 1);
  // Only verified members reply: a visitor and the support team can read and start, but not answer.
  const before = await last(); for (const p of [asha, dev]) { assert.equal((await p.post(u, { body: 'I am not a member yet.' })).statusCode, 403); const b2 = (await p.get(u)).body; assert.match(b2, /Verified members reply here/); assert.doesNotMatch(b2, /class="form say2"/) } assert.equal(await last(), before); assert.match((await sana.get(u)).body, /class="form say2"/);
  // The same press twice makes one reply.
  const n = await last(); await sana.post(u, { body: 'First reply here.' }); assert.equal(await last(), n);
  // A deleted message keeps the replies under it, and only its writer can delete it.
  assert.equal((await ravi.post(u + '/delete', { post: a })).statusCode, 403); await sana.post(u + '/delete', { post: a }); const now = (await ravi.get(u)).body; assert.doesNotMatch(now, /First reply here/); assert.match(now, /An answer to the reply/);
});

test('community: private details stay out, danger is met with help, and helpful counts once', async () => {
  const asha = await as('asha'), dev = await as('dev'), anon = new Person();
  for (const body of ['Call me on 98765 43210 and we can talk.', 'Write to me at someone@example.com please.', 'My number is 1234 5678 9012 for the form.']) assert.equal((await asha.post('/community/new', { ...post, body })).statusCode, 400, body);
  const r = await asha.post('/community/new', { ...post, body: 'My husband is beating me and I do not know what to do.' }); assert.equal(r.statusCode, 400); assert.match(r.body, /tel:112/); assert.match(r.body, /name="safe"/);
  const id = await start(asha, { title: 'This is Indian summer advice', body: 'This is Indian summer, so how do you keep your workshop cool?' }), u = '/community/' + id;
  await dev.post(u + '/helpful', { post: id }); assert.match((await anon.get(u)).body, /<b>1<\/b>/); await dev.post(u + '/helpful', { post: id }); assert.equal((await db.one(`SELECT count(*)::int n FROM thanks WHERE talk_id=$1`, [id])).n, 0);
  assert.equal((await asha.post(u + '/helpful', { post: id })).statusCode, 409, 'not your own'); assert.equal((await anon.post(u + '/helpful', { post: id })).statusCode, 303);
  for (let i = 0; i < 9; i++) await dev.post('/community/new', { ...post, title: `Conversation number ${'abcdefghi'[i]}` }); assert.ok((await db.one(`SELECT count(*)::int n FROM talks WHERE author_id=$1 AND open AND parent_id IS NULL AND created_at>now()-interval '1 hour'`, [dev.id])).n <= 5);
});

test('community: three reports hide a post until the office decides, and a kept post stays', async () => {
  const asha = await as('asha'), kiran = await as('kiran'), anon = new Person(), who = await Promise.all(['farhan', 'latha', 'meera', 'arjun', 'sana', 'imran'].map(as)), id = await start(asha, { title: 'A post that people report', body: 'Some words here that a few people do not like.' }), u = '/community/' + id;
  for (const p of who.slice(0, 2)) await p.post(u + '/report', { post: id, why: 'I do not like this' }); assert.equal((await anon.get(u)).statusCode, 200);
  await who[2].post(u + '/report', { post: id, why: 'I do not like this' }); assert.equal((await anon.get(u)).statusCode, 404); assert.equal((await asha.get(u)).statusCode, 200); assert.doesNotMatch((await anon.get('/community')).body, /people report/); assert.doesNotMatch((await anon.get('/')).body, /people report/);
  assert.match((await kiran.get('/office/talks')).body, /A post that people report/); await kiran.post('/office/talks/' + id, { do: 'keep' }); assert.equal((await anon.get(u)).statusCode, 200);
  for (const p of who.slice(3)) await p.post(u + '/report', { post: id, why: 'I do not like this' }); assert.equal((await anon.get(u)).statusCode, 200, 'the office already decided');
  await kiran.post('/office/talks/' + id, { do: 'hide', why: 'It breaks a rule' }); assert.equal((await anon.get(u)).statusCode, 404); assert.match((await asha.get(u)).body, /It breaks a rule/); assert.equal((await asha.post(u + '/appeal', { post: id, why: 'Please look again' })).statusCode, 303);
});

test('community: members’ discussions never open to the public', async () => {
  const anon = new Person(), ravi = await as('ravi'), asha = await as('asha');
  const secret = await db.q(`SELECT id,title FROM talks WHERE NOT open AND parent_id IS NULL`), list = (await anon.get('/community')).body + (await anon.get('/')).body; assert.ok(secret.length);
  for (const s of secret) { assert.equal((await anon.get('/community/' + s.id)).statusCode, 404); assert.ok(!list.includes(s.title)); assert.equal((await ravi.post('/community/' + s.id, { body: 'Trying the wrong door.' })).statusCode, 409); assert.equal((await asha.post(`/community/${s.id}/report`, { post: s.id, why: 'Trying the wrong door' })).statusCode, 409); assert.equal((await asha.post(`/community/${s.id}/helpful`, { post: s.id })).statusCode, 409); assert.equal(JSON.parse((await anon.get(`/community/${s.id}/status`)).body).status, '0') }
  const open = await db.one(`SELECT id,title FROM talks WHERE open AND parent_id IS NULL LIMIT 1`); assert.equal((await ravi.get('/members/' + open.id)).statusCode, 404); assert.ok(!(await ravi.get('/members')).body.includes(open.title));
});

test('accessibility: the community', async () => {
  const asha = await as('asha'), ravi = await as('ravi'), kiran = await as('kiran'), anon = new Person(), id = (await db.one(`SELECT parent_id id FROM talks WHERE open AND reply_to IS NOT NULL LIMIT 1`)).id;
  assert.deepEqual(await check([[anon, '/community'], [anon, '/community/' + id], [asha, '/community?mine=1'], [asha, '/community/' + id], [asha, '/community/new'], [ravi, '/community/name'], [kiran, '/office/talks'], [anon, '/gallery']]), []);
});

test('community: verified members come first, and the updates page is never half empty', async () => {
  const b = (await new Person().get('/community')).body, at = (n: string) => b.indexOf(`<b data-as-written>${n}</b><`); assert.ok(at('Ravi K.') > 0 && at('Ravi K.') < at('Dev M.'), 'a member before a visitor');
  assert.equal((await db.one(`SELECT count(*)::int n FROM talks t JOIN users u ON u.id=t.author_id WHERE t.open AND t.parent_id IS NOT NULL AND u.email='asha@demo.test'`)).n, 0);
  const up = (await new Person().get('/updates')).body; assert.match(up, /class="card link nw"/); assert.match(up, /Follow our work/); assert.doesNotMatch((await new Person().get('/ask')).body, /tel:112/);
});
