import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { as, send } from './help.ts';

test('accessibility: team and office pages', async () => {
  const priya = await as('priya'), kiran = await as('kiran'), latha = await as('latha'), s = await send();
  for (const email of ['a@demo.test', 'b@demo.test']) await send(undefined, { email });
  const arjun = await as('arjun'), meera = await as('meera'), q = await send(); await priya.post(`/team/inbox/${q.ref}/delegate`, { expert: arjun.id }); await priya.post(`/team/inbox/${q.ref}/invite`, { expert: meera.id, ask: 'Please add the tax part.' });
  assert.deepEqual(await check([[meera, '/team/help/' + q.ref], [arjun, '/team/answers/' + q.ref], [kiran, '/office/offers'], [priya, '/team/inbox'], [priya, '/team/inbox/' + s.ref], [priya, '/team/similar'], [priya, '/team/reports'], [latha, '/team/verify'], ...['/content', '/guide/new', '/media', '/pages', '/people', '/access', '/experts', '/chapters', '/complaints', '/talks', '/activity'].map(u => [kiran, '/office' + u] as [any, string])]), []);
});
