import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { as, db, send } from './help.ts';

test('accessibility: a question and the account pages', async () => {
  const s = await send(), asha = await as('asha'), priya = await as('priya'), t = await db.one(`SELECT id FROM talks WHERE parent_id IS NULL ORDER BY id LIMIT 1`);
  assert.deepEqual(await check([[s.p, '/questions/' + s.ref], ...['', '/questions', '/messages', '/profile', '/verification', '/membership', '/privacy', '/safety', '/contributions'].map(u => [asha, '/account' + u] as [any, string]), [priya, '/account/contributions'], [priya, '/account/offer/guide'], [priya, '/account/offer/time'], [priya, '/members'], [priya, '/members/new'], [priya, '/members/' + t.id]]), []);
});
