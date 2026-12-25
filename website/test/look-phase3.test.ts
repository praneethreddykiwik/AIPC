import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { as, db, Person, send } from './help.ts';

test('accessibility: phase 3 pages', async () => {
  const anon = new Person(), asha = await as('asha'), ravi = await as('ravi'), kiran = await as('kiran'), nisha = await as('nisha'), anita = await as('anita'), sana = await as('sana'), { ref } = await send(asha, { email: 'asha@demo.test' }), e = (await db.one(`SELECT id FROM posts WHERE signup`)).id;
  await asha.post('/account/roles', { role: 'reviewer', why: 'I have checked papers for ten years.' }); await ravi.post('/mentors/ask/' + sana.id, { goal: 'I want to lead a small team.' }); await asha.post(`/events/${e}/join`); const l = (p: any, ...u: string[]) => u.map(x => [p, x] as [any, string]);
  assert.deepEqual(await check([...l(anon, '/learn', '/learn/1', '/policy', '/policy/1', '/outside-help', '/companies', '/events/' + e), ...l(asha, '/account/roles', '/account/events', '/account/company', '/questions/' + ref), ...l(ravi, '/mentors', '/members?ask=1'), ...l(sana, '/mentors/pair/1', '/policy/1'), ...l(kiran, '/office/people', '/office/mentors', '/office/lessons', '/office/lessons/new', '/office/events', '/office/events/' + e, '/office/policy', '/office/policy/1', '/office/providers', '/office/providers/new', '/office/companies', '/office/post/new?kind=event'), ...l(nisha, '/team/national'), ...l(anita, '/office/finance?show=all')]), []);
});
