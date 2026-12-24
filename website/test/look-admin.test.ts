import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { answered, as, send } from './help.ts';

test('accessibility: the control room', async () => {
  const nisha = await as('nisha'), dev = await as('dev'), { ref } = await answered(), s = await send();
  await dev.post(`/admin/threads/${s.ref}/open`, { reason: 'The visitor called about this' });
  await nisha.post('/admin/health/costs', { month: new Date().toISOString().slice(0, 7), kind: 'Hosting', rupees: 900 });
  const r = await nisha.send('/admin/old-members', { agreed: '1' }, Buffer.from('name,email,member_number,valid_until\nA,a@b.in,Q1,2030-01-01\nB,b,Q2,2030-01-01'));
  assert.deepEqual(await check([...['', '/threads', '/threads/' + ref, '/work', '/accounts?show=team', '/accounts/' + dev.id, ...['work&days=all', 'membership', 'activity', 'roles'].map(t => '/accounts/3?tab=' + t), '/accounts/12?tab=membership', '/responses?days=all', '/members', '/mail', '/openings', '/settings', '/health', '/old-members', r.headers.location.slice(6)].map(u => [nisha, '/admin' + u] as [any, string]), [dev, '/admin/threads/' + s.ref]]), []);
});
