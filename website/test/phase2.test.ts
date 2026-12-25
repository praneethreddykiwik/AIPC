import test from 'node:test';
import assert from 'node:assert/strict';
import { Person, answered, as, db, good, send, status } from './help.ts';
import { trend } from '../src/reports.ts';

const mail = (to: string, like: string) => db.q(`SELECT * FROM emails WHERE to_email=$1 AND subject LIKE $2 ORDER BY id`, [to, like]);
const expert = async (p: Person & { id: number }, subject = 'tax') => { await db.q(`INSERT INTO grants(user_id,role,subject,expires_at) VALUES($1,'expert',$2,now()+interval '1 year')`, [p.id, subject]); return p };

test('two experts: one leads, the other adds a part, and neither can check the answer', async () => {
  const s = await send(undefined, { body: 'My landlord wants GST on my rent. Call 98765 12345. Is that right?' }), priya = await as('priya'), arjun = await as('arjun'), meera = await as('meera'), farhan = await as('farhan'), go = '/team/help/' + s.ref, ask = 'Please explain the tax part of this.';
  assert.equal((await priya.post(`/team/inbox/${s.ref}/invite`, { expert: meera.id, ask })).statusCode, 400, 'a lead comes first');
  await priya.post(`/team/inbox/${s.ref}/delegate`, { expert: arjun.id }); assert.equal((await meera.get(go)).statusCode, 403, 'closed before the request');
  assert.equal((await meera.post(`/team/answers/${s.ref}/invite`, { expert: farhan.id, ask })).statusCode, 403); assert.equal((await arjun.post(`/team/answers/${s.ref}/invite`, { expert: arjun.id, ask })).statusCode, 400);
  assert.equal((await arjun.post(`/team/answers/${s.ref}/invite`, { expert: meera.id, ask })).statusCode, 303); assert.equal((await arjun.post(`/team/answers/${s.ref}/invite`, { expert: meera.id, ask })).statusCode, 400, 'asked once');
  assert.equal((await mail('meera@demo.test', 'Please add your part%')).length, 1); assert.match((await meera.get('/team/answers')).body, /Add your part/);
  const seen = (await meera.get(go)).body; assert.match(seen, /Please explain the tax part/); assert.doesNotMatch(seen, /98765/); assert.equal((await meera.get('/team/answers/' + s.ref)).statusCode, 403, 'only the lead writes the answer');
  assert.equal((await meera.post(go, { body: 'short' })).statusCode, 400); await meera.post(go, { body: 'GST on a home rented to live in is a different case from a shop.', sources: 'CBIC https://www.cbic.gov.in' });
  assert.doesNotMatch((await s.p.get('/questions/' + s.ref)).body, /different case from a shop/, 'the visitor waits for the checked answer');
  const part = (await db.one(`SELECT id FROM parts WHERE body<>'' ORDER BY id DESC LIMIT 1`)).id; assert.equal((await meera.post(`/team/answers/${s.ref}/use`, { part })).statusCode, 403);
  for (let i = 0; i < 2; i++) assert.equal((await arjun.post(`/team/answers/${s.ref}/use`, { part })).statusCode, 303); const a = await db.one(`SELECT a.body,a.sources FROM answers a JOIN questions q ON q.id=a.question_id WHERE q.ref=$1`, [s.ref]); assert.equal(a.body.match(/different case/g).length, 1); assert.match(a.sources, /cbic/);
  await db.q(`INSERT INTO grants(user_id,role) VALUES($1,'reviewer')`, [meera.id]);
  await arjun.post('/team/answers/' + s.ref, { body: good + '\n\n' + a.body, sources: a.sources, p: ['1', '2'], do: 'send' }); assert.equal(await status(s.ref), 'review'); assert.equal((await meera.get(go)).statusCode, 403, 'closed once it is sent');
  const ok = { ck: ['0', '1', '2', '3', '4', '5'], do: 'approve' }; assert.doesNotMatch((await meera.get('/team/review')).body, new RegExp(s.ref)); assert.equal((await meera.get('/team/review/' + s.ref)).statusCode, 403); assert.equal((await meera.post('/team/review/' + s.ref, ok)).statusCode, 403);
  assert.match((await farhan.get('/team/review/' + s.ref)).body, /Parts from other experts/); assert.equal((await farhan.post('/team/review/' + s.ref, ok)).statusCode, 303); assert.match((await s.p.get('/questions/' + s.ref)).body, /different case from a shop/);
  assert.match((await meera.get('/account/contributions')).body, new RegExp('Parts I added[\\s\\S]*' + s.ref));
});
test('two experts: a helper can say no, and a request is dropped when the lead sends the answer', async () => {
  const priya = await as('priya'), arjun = await as('arjun'), meera = await as('meera'), ask = 'Please explain the tax part.', go = async () => { const s = await send(); await priya.post(`/team/inbox/${s.ref}/delegate`, { expert: arjun.id }); assert.equal((await priya.post(`/team/inbox/${s.ref}/invite`, { expert: meera.id, ask })).statusCode, 303); return s };
  const s = await go(); assert.equal((await meera.post(`/team/help/${s.ref}/no`, { why: 'Not my subject at all' })).statusCode, 303); assert.match((await arjun.get('/team/answers/' + s.ref)).body, /Not my subject at all/); assert.equal((await meera.get('/team/help/' + s.ref)).statusCode, 403);
  const t = await go(); await arjun.post('/team/answers/' + t.ref, { body: good, sources: '', p: ['1', '2'], do: 'send' }); assert.equal((await db.one(`SELECT p.status FROM parts p JOIN questions q ON q.id=p.question_id WHERE q.ref=$1`, [t.ref])).status, 'closed');
  const mine = await send(undefined, { email: 'meera@demo.test' }); await priya.post(`/team/inbox/${mine.ref}/delegate`, { expert: arjun.id }); assert.equal((await arjun.post(`/team/answers/${mine.ref}/invite`, { expert: meera.id, ask })).statusCode, 400, 'never on your own question');
});
test('offers: members only, checked by someone else, and never public at once', async () => {
  const ravi = await as('ravi'), asha = await as('asha'), kiran = await as('kiran'), anon = new Person(), v = { title: 'Pricing small jobs', subject: 'business', body: 'Start from your hours.\n\n1. Write down each hour you work.\n2. Add the cost of materials and travel.\n3. Tell the customer the price first.', sources: 'MSME https://msme.gov.in' };
  assert.equal((await asha.get('/account/offer/time')).statusCode, 403); assert.equal((await asha.post('/account/offer/guide', v)).statusCode, 403); assert.match((await anon.get('/account/offer/time')).headers.location, /signin/); assert.equal((await ravi.get('/account/offer/constructor')).statusCode, 404);
  assert.equal((await ravi.post('/account/offer/guide', { ...v, sources: '' })).statusCode, 400); assert.equal((await ravi.post('/account/offer/guide', { ...v, body: v.body + ' Call 9876543210.' })).statusCode, 400);
  assert.equal((await ravi.post('/account/offer/guide', v)).statusCode, 303); assert.equal((await ravi.post('/account/offer/time', { ...v, hours: 200 })).statusCode, 400); assert.equal((await ravi.post('/account/offer/time', { ...v, hours: 6 })).statusCode, 303); assert.equal((await ravi.post('/account/offer/activity', v)).statusCode, 303);
  const [g, t, a] = await db.q(`SELECT id FROM offers ORDER BY id`); assert.equal((await ravi.post('/office/offers/' + g.id, { do: 'accept' })).statusCode, 403); assert.equal((await (await as('dev')).get('/office/offers')).statusCode, 403); assert.match((await kiran.get('/office/offers')).body, /6 hours each month/);
  const to = (await kiran.post('/office/offers/' + g.id, { do: 'accept' })).headers.location; assert.match(to, /^\/office\/guide\/\d+/); assert.equal((await kiran.get(to)).statusCode, 200); assert.doesNotMatch((await anon.get('/help')).body, /Pricing small jobs/); assert.equal((await kiran.post('/office/offers/' + g.id, { do: 'accept' })).statusCode, 409);
  assert.equal((await kiran.post('/office/offers/' + a.id, { do: 'refuse' })).statusCode, 400); await kiran.post('/office/offers/' + a.id, { do: 'refuse', note: 'We need a date for this' }); assert.match((await ravi.get('/account/contributions')).body, /We need a date for this/); assert.doesNotMatch((await anon.get('/updates')).body, /Pricing small jobs/);
  await kiran.post('/office/offers/' + t.id, { do: 'accept' }); assert.match((await kiran.get('/office/offers')).body, /People who give their time[\s\S]*Pricing small jobs/); assert.equal((await asha.post(`/account/offers/${t.id}/back`)).statusCode, 409); assert.equal((await ravi.post(`/account/offers/${t.id}/back`)).statusCode, 303); assert.equal((await db.one(`SELECT status FROM offers WHERE id=$1`, [t.id])).status, 'withdrawn');
});
test('nobody decides about their own offer', async () => {
  const kiran = await as('kiran'); await expert(kiran); await kiran.post('/account/offer/time', { title: 'Evening hours', subject: 'tax', body: 'I can help on weekday evenings.', hours: 4 });
  const o = await db.one(`SELECT id FROM offers ORDER BY id DESC LIMIT 1`); assert.equal((await kiran.post('/office/offers/' + o.id, { do: 'accept' })).statusCode, 403); assert.equal((await (await as('nisha')).post('/office/offers/' + o.id, { do: 'accept' })).statusCode, 303);
});
test('profession pages show who leads and only the right events', async () => {
  const kiran = await as('kiran'), anon = new Person(), e = (title: string, profession: string) => kiran.post('/office/post/new', { kind: 'event', title, body: 'Come and ask.', at: '2030-01-05T11:00', place: 'Online', profession, do: 'publish' });
  await e('Evening for lawyers', 'Lawyer'); await e('Evening for engineers', 'Engineer'); await e('Wrong field', 'Astronaut'); const b = (await anon.get('/professions/lawyer')).body;
  assert.match(b, /Who leads these subjects[\s\S]*Sana R\./); assert.match(b, /Evening for lawyers/); assert.doesNotMatch(b, /Evening for engineers|Wrong field/); assert.match((await anon.get('/updates')).body, /Evening for engineers/);
});
test('trends: twelve steps, the right month, and only the teams a head runs', async () => {
  const a = await answered(); await db.q(`UPDATE questions SET created_at=now()-interval '10 hours' WHERE ref=$1`, [a.ref]); await db.q(`UPDATE questions SET created_at=now()-interval '20 months' WHERE id=(SELECT min(id) FROM questions)`);
  for (const unit of ['month', 'week'] as const) { const l = await trend(db, true, [], unit); assert.equal(l.length, 12); const { n } = await db.one(`SELECT count(DISTINCT question_id)::int n FROM messages WHERE kind='answer' AND created_at>now()-interval '10 weeks'`); assert.equal(l.reduce((x, r) => x + r.gone, 0), n); assert.ok(l.at(-1)!.hours >= 0) }
  assert.ok((await trend(db, true, [], 'month')).reduce((x, r) => x + r.came, 0) < (await db.one(`SELECT count(*)::int n FROM questions`)).n, 'older ones are left out'); assert.equal((await trend(db, false, [], 'month')).reduce((x, r) => x + r.came, 0), 0);
  const b = (await (await as('priya')).get('/team/reports?by=week')).body; assert.match(b, /Week from/); assert.doesNotMatch(b, /landlord/);
});
test('Telugu reaches the question teams, and never changes what a person wrote', async () => {
  const s = await send(undefined, { body: 'My landlord wants me to leave in two days. What are my rights?' }), priya = await as('priya'); await priya.post('/language', { to: 'te', back: '/' });
  const b = (await priya.get('/team/inbox/' + s.ref)).body; assert.match(b, /నిపుణులకు పంపండి/); assert.match(b, /<h1 data-as-written>My landlord wants me to leave/); assert.match(b, /My landlord wants me to leave/); assert.match((await priya.get('/team/reports')).body, /కాలక్రమంలో/);
});
