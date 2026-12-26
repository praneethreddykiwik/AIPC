import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from './axe.ts';
import { Person, as, db } from './help.ts';
import { activity } from '../src/seed-activity.ts';
import { roles } from '../src/profiles.ts';

const cast: Record<string, string> = { ravi: 'member', asha: 'visitor', nisha: 'admin', chairman: 'chairman', sana: 'leader', priya: 'head', meera: 'expert', arjun: 'expert', farhan: 'reviewer', latha: 'verifier', imran: 'verifier', kiran: 'office', dev: 'support', anita: 'finance' };

test('the sample activity is added only once', async () => {
  await activity(db);
  const n = async () => (await db.one(`SELECT (SELECT count(*) FROM questions) q,(SELECT count(*) FROM memberships) m,(SELECT count(*) FROM events) e`)), a = await n();
  assert.ok(Number(a.q) > 100 && Number(a.m) > 40); await activity(db); assert.deepEqual(await n(), a);
});
test('the demo page names every role, and each person opens their own profile', async () => {
  const demo = (await new Person().get('/role-access')).body;
  for (const r of Object.values(roles)) assert.ok(demo.includes(`<h3>${r.name}</h3>`), r.name);
  for (const [who, role] of Object.entries(cast)) {
    const p = await as(who), b = await p.get(role === 'chairman' ? '/chairman' : '/profile'); assert.equal(b.statusCode, 200, who);
    if (role !== 'chairman') assert.match(b.body, new RegExp(`<h1>${roles[role].name}</h1>`), who);
    assert.match(b.body, /What this role can do/); assert.match(b.body, /What this role cannot do/); assert.doesNotMatch(b.body, /@demo\.test/, who);
    for (const [name, , to] of roles[role].can) assert.equal((await p.get(to)).statusCode, 200, `${who}: ${name}`);
  }
  const enter = await new Person().post(`/role-access/as/${(await as('meera')).id}`); assert.match(String(enter.headers.location), /^\/profile/);
});
test('only the chairman and an admin follow the whole organisation', async () => {
  const pages = ['/chairman', '/chairman/team', '/chairman/members', '/chairman/people/2'];
  for (const [who, role] of Object.entries(cast)) { const p = await as(who); for (const u of pages) assert.equal((await p.get(u)).statusCode, ['admin', 'chairman'].includes(role) ? 200 : 403, who + u) }
  for (const u of [...pages, '/profile']) assert.notEqual((await new Person().get(u)).statusCode, 200, u);
});
test('the chairman sees numbers, never questions, contact details or a hidden name', async () => {
  const ch = await as('chairman'), hidden = await db.one(`SELECT u.id,u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE NOT u.show_name AND NOT EXISTS(SELECT 1 FROM live_grants g WHERE g.user_id=u.id) LIMIT 1`), all = await db.q(`SELECT id FROM users WHERE closed_at IS NULL LIMIT 40`);
  assert.ok(hidden); const p = (await ch.get('/chairman/people/' + hidden.id)).body; assert.doesNotMatch(p, new RegExp(hidden.name.replace('.', '\\.')));
  for (const u of ['/chairman', '/chairman/team', '/chairman/members', ...all.map((x: any) => '/chairman/people/' + x.id)]) { const b = (await ch.get(u)).body; assert.doesNotMatch(b, /@demo\.test|\[Sample\]|9000000000/, u) }
  for (const u of ['/admin', '/admin/threads', '/admin/accounts', '/team/inbox', '/team/verify', '/office/finance', '/office/people']) assert.equal((await ch.get(u)).statusCode, 403, u);
  assert.equal((await ch.get('/chairman/people/999999')).statusCode, 404);
});
test('the numbers on a profile match the work', async () => {
  const meera = await as('meera'), n = (await db.one(`SELECT count(*)::int n FROM questions WHERE expert_id=$1 AND status IN('answered','solved')`, [meera.id])).n, seen = (b: string) => b.match(/<b>(\d+)<\/b><span>people answered/)?.[1];
  assert.equal(seen((await meera.get('/profile')).body), String(n)); assert.equal(seen((await (await as('chairman')).get('/chairman/people/' + meera.id)).body), String(n));
  const ravi = await as('ravi'), b = (await ravi.get('/profile')).body; assert.match(b, /<b>₹1,000<\/b><span>paid/); assert.match(b, /Membership card/);
  assert.match((await ravi.get('/profile?as=admin')).body, /<h1>Member<\/h1>/);
});
test('accessibility: every profile and the chairman’s pages', async () => {
  const l: any[] = [[new Person(), '/role-access']]; for (const [who, role] of Object.entries(cast)) l.push([await as(who), role === 'chairman' ? '/chairman' : '/profile']);
  const ch = await as('chairman'); for (const u of ['/chairman/team', '/chairman/members', '/chairman/people/2', '/chairman/people/12']) l.push([ch, u]);
  assert.deepEqual(await check(l), []);
});
