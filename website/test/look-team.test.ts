import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { as, send } from './help.ts';

test('accessibility: team and office pages', async () => {
  const ravi = await as('ravi'), kiran = await as('kiran'), latha = await as('latha'), s = await send();
  for (const email of ['a@demo.test', 'b@demo.test']) await send(undefined, { email });
  const arjun = await as('arjun'), meera = await as('meera'), q = await send(); await ravi.post(`/team/inbox/${q.ref}/delegate`, { expert: arjun.id }); await ravi.post(`/team/inbox/${q.ref}/invite`, { expert: meera.id, ask: 'Please add the tax part.' });
  assert.deepEqual(await check([[meera, '/team/help/' + q.ref], [arjun, '/team/answers/' + q.ref], [kiran, '/office/offers'], [ravi, '/team/inbox'], [ravi, '/team/inbox/' + s.ref], [ravi, '/team/similar'], [ravi, '/team/reports'], [latha, '/team/verify'], ...['/content', '/guide/new', '/media', '/pages', '/people', '/access', '/experts', '/chapters', '/complaints', '/talks', '/activity'].map(u => [kiran, '/office' + u] as [any, string])]), []);
});
