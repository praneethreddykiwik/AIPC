import test from 'node:test';
import assert from 'node:assert/strict';

process.env.RENDER = 'true'; process.env.TRUST_PROXY = '1';
const help = await import('./help.ts');
const { build } = await import('../src/app.ts');

test('on Render, each visitor has their own limit, whichever server passes them on', async () => {
  const app = await build(help.db);
  const go = (visitor: string, n: number) => app.inject({ method: 'POST', url: '/signin/backup', payload: 'email=nobody%40example.com&code=0', headers: { host: 'site.test', origin: 'http://site.test', 'content-type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': visitor, 'x-forwarded-for': `${visitor}, 10.0.0.${n}` } }).then(r => r.statusCode);
  for (let i = 0; i < 10; i++) assert.equal(await go('203.0.113.5', i), 400);
  assert.equal(await go('203.0.113.5', 11), 429, 'the 11th try is stopped');
  assert.equal(await go('203.0.113.6', 1), 400, 'someone else can still try');
  await app.close();
});
