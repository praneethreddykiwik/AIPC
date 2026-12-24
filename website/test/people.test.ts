import test from 'node:test';
import assert from 'node:assert/strict';
import { Person, answered, as, db, send, soon } from './help.ts';

const row = (b: string, name: string) => b.match(new RegExp(`<tr><td>${name}[\\s\\S]*?</tr>`))?.[0].replace(/<[^>]+>/g, '|') ?? '';
const oneSpace = (s: string) => s.replace(/\|+/g, '|');

test('support sees the account, but not the work, membership, activity or roles of a person', async () => {
  const dev = await as('dev'), nisha = await as('nisha'), arjun = await as('arjun'), u = '/admin/accounts/' + arjun.id;
  for (const t of ['work', 'membership', 'activity', 'roles']) { const b = (await dev.get(`${u}?tab=${t}`)).body; assert.match(b, /Account since/, t); assert.doesNotMatch(b, /How they respond|What they did|Give a role|<h2>Applications/, t) }
  for (const [t, w] of [['work', /How they respond/], ['membership', /<h2>Membership/], ['activity', /What they did/], ['roles', /Give a role/]] as const) assert.match((await nisha.get(`${u}?tab=${t}`)).body, w);
  assert.equal((await dev.post(u + '/role', { role: 'reviewer', reason: 'Trying this' })).statusCode, 403);
  assert.doesNotMatch((await dev.get('/admin/accounts')).body, /<b>Everyone|show=members/);
});
test('the time an expert takes leaves out waiting for the visitor and the reviewer', async () => {
  const nisha = await as('nisha'), meera = await as('meera'), q = await db.one(`SELECT id,ref FROM questions ORDER BY id LIMIT 1`), t0 = `now()-interval '100 hours'`;
  await db.q(`DELETE FROM events WHERE actor_id=$1`, [meera.id]);
  const s = await send(), id = (await db.one(`SELECT id FROM questions WHERE ref=$1`, [s.ref])).id; await db.q(`DELETE FROM events WHERE question_id=$1`, [id]);
  const ev = (type: string, who: number | null, h: number) => db.q(`INSERT INTO events(question_id,actor_id,type,note,created_at) VALUES($1,$2,$3,'',${t0}+make_interval(hours=>$4))`, [id, who, type, h]);
  await ev('received', null, 0); await ev('delegated', 1, 5);
  await db.q(`INSERT INTO messages(question_id,side,kind,body,created_at) VALUES($1,'visitor','reply','More facts',${t0}+interval '30 hours')`, [id]);
  await ev('review', meera.id, 40); await ev('sent_back', 4, 60); await ev('review', meera.id, 64);
  const b = (await nisha.get(`/admin/accounts/${meera.id}?tab=work`)).body, r = oneSpace(row(b, 'Answers written'));
  // 10 hours after the reply, then 4 hours after it came back. Never 35 or 59.
  assert.match(r, /\|2\|7 hours\|10 hours\|2 of 2\|/); assert.match(b, /<b>1<\/b>Sent back to improve/);
  assert.match((await nisha.get('/admin/responses')).body, /Meera[\s\S]*?Answers written: 2/); assert.ok(q);
});
test('a profile never shows the words of a question or an answer', async () => {
  const nisha = await as('nisha'), { ref } = await answered(), said = await db.q(`SELECT body FROM messages m JOIN questions q ON q.id=m.question_id WHERE q.ref=$1`, [ref]), who = await db.q(`SELECT DISTINCT actor_id id FROM events WHERE actor_id IS NOT NULL`);
  for (const { id } of who) for (const t of ['work&days=all', 'activity', 'about']) { const b = (await nisha.get(`/admin/accounts/${id}?tab=${t}`)).body; for (const s of said) assert.ok(!b.includes(s.body.slice(0, 30)), `${id} ${t}`) }
});
test('signing in is written down for 180 days, and removed with the account', async () => {
  const nisha = await as('nisha'), p = new Person(), email = 'newcomer@demo.test'; await p.post('/signin', { email });
  const code = (await db.one(`SELECT subject FROM emails WHERE to_email=$1 ORDER BY id DESC LIMIT 1`, [email])).subject.match(/\d{6}/)[0]; assert.equal((await p.post('/signin/code', { code, name: 'New Comer', agree: '1' })).statusCode, 303);
  const id = (await db.one(`SELECT id FROM users WHERE email=$1`, [email])).id; assert.match((await nisha.get(`/admin/accounts/${id}?tab=activity`)).body, /<b>Signed in<\/b>/);
  await db.q(`INSERT INTO signins(user_id,at) VALUES($1,now()-interval '181 days')`, [id]); const { upkeep } = await import('../src/questions.ts'); await upkeep(db as any);
  assert.equal((await db.one(`SELECT count(*)::int n FROM signins WHERE user_id=$1`, [id])).n, 1);
});
test('roles are given and removed from a profile, with the same rules as everywhere', async () => {
  const nisha = await as('nisha'), asha = await as('asha'), u = '/admin/accounts/' + asha.id;
  assert.equal((await nisha.post(u + '/role', { role: 'expert', reason: 'Good' })).statusCode, 400); assert.equal((await nisha.post(`/admin/accounts/${nisha.id}/role`, { role: 'reviewer', reason: 'Me too' })).statusCode, 400);
  assert.equal((await nisha.post(u + '/role', { role: 'support', until: soon(30), reason: 'Agreed on Monday' })).headers.location.split('&')[0], u + '?tab=roles'); assert.equal((await (await as('asha')).get('/admin')).statusCode, 200);
  const g = await db.one(`SELECT id FROM grants WHERE user_id=$1 AND ended_at IS NULL`, [asha.id]), r = await nisha.post(`/office/people/${g.id}/remove`, { reason: 'Finished', from: 'profile' }); assert.match(r.headers.location, new RegExp(`^${u}`)); assert.match((await nisha.get(u + '?tab=roles')).body, /Earlier roles/);
});
test('several people can be added at once, and one mistake does not stop the others', async () => {
  const nisha = await as('nisha'), add = (email: string, more = {}) => nisha.post('/office/people', { email, role: 'reviewer', reason: 'Agreed on Monday', ...more });
  assert.equal((await add('one@demo.test, two@demo.test')).statusCode, 303); assert.equal((await db.one(`SELECT count(*)::int n FROM role_asks WHERE email IN('one@demo.test','two@demo.test') AND status='open'`)).n, 2);
  const r = await add('two@demo.test three@demo.test nisha@demo.test'); assert.equal(r.statusCode, 400); assert.match(r.body, /Done for 1 of 3/); assert.ok(await db.one(`SELECT 1 FROM role_asks WHERE email='three@demo.test'`));
  assert.equal((await add('ok@demo.test, not an email')).statusCode, 400); assert.ok(!await db.one(`SELECT 1 FROM role_asks WHERE email='ok@demo.test'`));
});
test('the member list gives each person one status, and filters work', async () => {
  const nisha = await as('nisha'), priya = await as('priya'), get = async (q: string) => (await nisha.get('/admin/members' + q)).body, m = await db.one(`SELECT id,ends_at FROM memberships WHERE user_id=$1`, [priya.id]);
  assert.match(await get('?st=active'), /Priya/); assert.doesNotMatch(await get('?st=ended'), /Priya/);
  await db.q(`UPDATE memberships SET ends_at=now()+interval '20 days' WHERE id=$1`, [m.id]); assert.match(await get('?st=ending'), /Priya/); assert.doesNotMatch(await get('?st=active'), /Priya/);
  await db.q(`UPDATE memberships SET ends_at=now()-interval '1 day' WHERE id=$1`, [m.id]); assert.match(await get('?st=ended'), /Priya/); await db.q(`UPDATE memberships SET ends_at=$2 WHERE id=$1`, [m.id, m.ends_at]);
  assert.doesNotMatch(await get('?q=%25'), /Priya/, 'a percent sign is not a wildcard'); assert.equal((await nisha.get('/admin/members?st=constructor&page=-4')).statusCode, 200);
});
test('the open test inbox hides most of a real email address', async () => {
  await db.q(`INSERT INTO emails(to_email,subject,body) VALUES('someone.real@mail.in','Hello','x')`); const b = (await new Person().get('/demo/inbox')).body; assert.match(b, /so•••@mail\.in/); assert.doesNotMatch(b, /someone\.real/);
});
