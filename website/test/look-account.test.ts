import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { as, db, send } from './help.ts';

test('accessibility: a question and the account pages', async () => {
  const s = await send(), asha = await as('asha'), ravi = await as('ravi'), t = await db.one(`SELECT id FROM talks WHERE parent_id IS NULL ORDER BY id LIMIT 1`);
  assert.deepEqual(await check([[s.p, '/questions/' + s.ref], ...['', '/questions', '/messages', '/profile', '/verification', '/membership', '/privacy', '/safety', '/contributions'].map(u => [asha, '/account' + u] as [any, string]), [ravi, '/account/contributions'], [ravi, '/account/offer/guide'], [ravi, '/account/offer/time'], [ravi, '/members'], [ravi, '/members/new'], [ravi, '/members/' + t.id]]), []);
});
