import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { Person, approve, as, db, openDb, sharp, soon } from './help.ts';
import { config, rules } from '../src/config.ts';
import { csv, date } from '../src/old-members.ts';
import { checkFile, ping } from '../src/scan.ts';
import { checks, clearSlips, slip, watch } from '../src/watch.ts';
import { backup, restore } from '../src/backup.ts';

const head = 'Name,Email,Phone,State,District,Profession,Member number,Joined on,Valid until\r\n', put = (p: any, s: string | Buffer, f = { agreed: '1' } as any) => p.send('/admin/old-members', f, Buffer.from(s as any));
test('reads a member list the way people really save one', () => {
  assert.deepEqual(csv('\uFEFFa,b\r\n"x, y","say ""hi"""\n\n1,2'), [['a', 'b'], ['x, y', 'say "hi"'], ['1', '2']]); assert.throws(() => csv('a\n"open'), /never closed/);
  assert.equal(date('31/03/2027'), '2027-03-31'); assert.equal(date('2027-3-1'), '2027-03-01'); assert.equal(date('31/02/2027'), ''); assert.equal(date('03-31-2027'), ''); assert.equal(date('soon'), '');
});
test('old members: only an admin, checked first, and nobody is told or added without saying yes', async () => {
  const nisha = await as('nisha'), kiran = await as('kiran'), dev = await as('dev'), asha = await as('asha'), n = async () => (await db.one(`SELECT (SELECT count(*)::int FROM users) u,(SELECT count(*)::int FROM emails) e,(SELECT count(*)::int FROM memberships) m`));
  for (const p of [kiran, dev]) { assert.equal((await p.get('/admin/old-members')).statusCode, 403); assert.equal((await put(p, head)).statusCode, 403) }
  assert.match((await nisha.get('/admin/old-members/template.csv')).body, /^name,email/); assert.match((await put(nisha, 'Name,Email\nA,b@c.in')).body, /Missing: member_number, valid_until/); assert.equal((await put(nisha, Buffer.from([0xff, 0xfe, 65, 0]))).statusCode, 400); assert.equal((await put(nisha, head + 'x', {})).statusCode, 400);
  const was = await n(), r = await put(nisha, head + ['"Rao, Asha",ASHA@demo.test,9000000001,telangana,Hyderabad,lawyer,M-77,01/04/2025,' + soon(400), 'B,asha@demo.test,,,,,M-78,,2030-01-01', 'C,priya@demo.test,,,,,M-79,,2030-01-01', 'D,d@example.in,,,,,M-77,,2030-01-01', 'E,not an email,,,,,M-80,,2030-01-01', 'F,f@example.in,,,,,M-81,,31/02/2030', '<b>G</b>,g@example.in,,,,,M-82,,2020-01-01'].join('\r\n'));
  assert.equal(r.statusCode, 303); const go = r.headers.location, b = (await nisha.get(go)).body; assert.match(b, /2 people ready\. 5 lines left out/); assert.match(b, /Line 3\. This email is already/); assert.match(b, /Line 5\. This member number/); assert.doesNotMatch(b, /<b>G<\/b>|asha@demo/i); assert.deepEqual(await n(), was);
  assert.doesNotMatch((await asha.get('/account/membership')).body, /We found your old/); await nisha.post(go + '/add'); assert.equal((await nisha.post(go + '/add')).statusCode, 409); assert.deepEqual(await n(), was, 'still no account, email or membership');
  assert.match((await asha.get('/account/membership')).body, /M-77/); assert.doesNotMatch((await dev.get('/account/membership')).body, /M-77/); assert.equal((await dev.post('/account/membership/old', { mine: '1' })).statusCode, 400);
  assert.equal((await asha.post('/account/membership/old')).statusCode, 400); assert.equal((await asha.post('/account/membership/old', { mine: '1' })).statusCode, 303); assert.equal((await asha.post('/account/membership/old', { mine: '1' })).statusCode, 400);
  const page = (await asha.get('/account/membership')).body; assert.match(page, /M-77/); assert.match(page, /Active/); assert.doesNotMatch(page, /Verified member, /, 'nobody has checked the profession yet'); assert.equal((await db.one(`SELECT (ends_at AT TIME ZONE 'Asia/Kolkata')::date::text d FROM memberships WHERE number='M-77'`)).d, soon(400)); assert.equal((await asha.get('/members')).statusCode, 200); assert.equal((await db.one(`SELECT name FROM old_members WHERE number='M-77'`)).name, '', 'the copy is gone');
  assert.equal((await nisha.post(go + '/remove')).statusCode, 400); await nisha.post(go + '/remove', { sure: '1' }); assert.equal((await db.one(`SELECT count(*)::int n FROM old_members WHERE number IN('M-77','M-82')`)).n, 1); assert.equal((await asha.get('/members')).statusCode, 200, 'a confirmed member stays');
});
test('files: programs inside a PDF are refused and pictures are drawn again', async () => {
  const pdf = (s: string) => Buffer.from('%PDF-1.4 ' + s), type = 'application/pdf';
  for (const s of ['/OpenAction << /S /JavaScript >>', '/J#53 (x)', '/Launch', '/EmbeddedFile']) await assert.rejects(checkFile(pdf(s), type), /holds a program/, s);
  assert.equal((await checkFile(pdf('/Title (JS notes) /JSomething'), type)).scanned, false);
  const jpg = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#214D3D' } }).jpeg().toBuffer(), out = (await checkFile(Buffer.concat([jpg, Buffer.from('<script>evil()</script>')]), 'image/jpeg')).file;
  assert.equal(out.includes('evil'), false); assert.equal((await sharp(out).metadata()).format, 'jpeg'); await assert.rejects(checkFile(Buffer.from([0xff, 0xd8, 0xff, 1, 2]), 'image/jpeg'), /could not open/);
});
test('virus scanner: a bad file, a good file, and a scanner that is down', async () => {
  let got: any = Buffer.alloc(0);
  const s = createServer(k => { let b: any = Buffer.alloc(0); k.on('data', (d: any) => { b = Buffer.concat([b, d]); if (b.toString().startsWith('zPING\0')) return void k.end('PONG\0'); if (b.length > 14 && b.subarray(-4).equals(Buffer.alloc(4))) { got = Buffer.alloc(0); for (let i = 10; b.readUInt32BE(i); i += 4 + b.readUInt32BE(i)) got = Buffer.concat([got, b.subarray(i + 4, i + 4 + b.readUInt32BE(i))]); k.end(got.includes('EICAR') ? 'stream: Eicar-Signature FOUND\0' : 'stream: OK\0') } }) });
  await new Promise<void>(r => s.listen(0, '127.0.0.1', r)); config.clamav = '127.0.0.1:' + (s.address() as any).port;
  try {
    const big = Buffer.concat([Buffer.from('%PDF-1.4 '), Buffer.alloc(150_000, 65)]); assert.equal((await checkFile(big, 'application/pdf')).scanned, true); assert.ok(got.equals(big), 'the scanner gets every byte'); assert.equal(await ping(), true);
    const meera = await as('meera'), latha = await as('latha'); assert.equal((await meera.upload(Buffer.from('%PDF-1.4 EICAR'))).statusCode, 400); assert.equal((await db.one(`SELECT count(*)::int n FROM files WHERE kind='proof'`)).n, 0, 'a bad file is never kept');
    assert.equal((await meera.upload(Buffer.from('%PDF-1.4 fine'))).statusCode, 303); const a = await db.one(`SELECT id FROM applications ORDER BY id DESC LIMIT 1`); assert.match((await latha.get('/team/verify/' + a.id)).body, /Virus check passed/);
    await new Promise(r => s.close(r)); assert.equal((await (await as('priya')).upload(Buffer.from('%PDF-1.4 fine'))).statusCode, 400, 'no scanner, no upload'); assert.equal((await checks(db)).find(x => x.key === 'scanner')!.bad, true);
  } finally { config.clamav = ''; s.close() }
});
test('alerts: every admin hears once, again only after it was fine', async () => {
  const mails = async () => (await db.q(`SELECT * FROM emails WHERE subject LIKE 'The website needs attention: Page errors%'`)), out: string[] = [], tell = async (_u: string, t: string) => { out.push(t) }; config.alertUrl = 'https://alerts.example';
  try {
    clearSlips(); await watch(db, tell); out.length = 0; for (let i = 0; i < 5; i++) slip(); await watch(db, tell); await watch(db, tell); assert.equal((await mails()).length, 1); assert.equal((await mails())[0].to_email, 'nisha@demo.test'); assert.equal(out.length, 1);
    clearSlips(); await watch(db, tell); for (let i = 0; i < 5; i++) slip(); await watch(db, async () => { throw new Error('down') }); assert.equal((await mails()).length, 2);
    assert.match((await (await as('nisha')).get('/admin/health')).body, /Not connected<\/span>[\s\S]*Still open/);
  } finally { config.alertUrl = ''; clearSlips() }
});
test('costs: admins only, one amount for each kind, and a limit that warns', async () => {
  const nisha = await as('nisha'), kiran = await as('kiran'), month = (await db.one(`SELECT to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM') m`)).m, cost = (o: any) => nisha.post('/admin/health/costs', { month, kind: 'Hosting', rupees: 900, ...o });
  assert.equal((await kiran.get('/admin/health')).statusCode, 403); assert.equal((await kiran.post('/admin/health/costs', { month, kind: 'Hosting', rupees: 1 })).statusCode, 403); for (const o of [{ rupees: -1 }, { rupees: '' }, { rupees: 1.5 }, { kind: 'Gifts' }, { month: '2026-13' }]) assert.equal((await cost(o)).statusCode, 400);
  await cost({}); await cost({ rupees: 1200 }); await cost({ kind: 'Database', rupees: 0 }); assert.equal((await db.one(`SELECT sum(rupees)::int n FROM costs`)).n, 1200);
  const now = { hoursToAssign: rules.hoursToAssign, hoursToAnswer: rules.hoursToAnswer, mostOpen: rules.mostOpen, sessionDays: rules.sessionDays, fee: rules.fee, reason: 'Agreed by the office' };
  assert.equal((await nisha.post('/admin/settings', { ...now, budget: '' })).statusCode, 400); assert.equal((await nisha.post('/admin/settings', { ...now, budget: 1000 })).statusCode, 303); assert.equal((await checks(db)).find(x => x.key === 'budget')!.bad, true); assert.match((await nisha.get('/admin/health')).body, /Over the limit/);
  assert.equal((await nisha.post('/admin/settings', { ...now, budget: 0 })).statusCode, 303); assert.equal(rules.budget, 0);
});
test('Telugu guides stay drafts until two people agree, then readers can switch', async () => {
  const kiran = await as('kiran'), nisha = await as('nisha'), anon = new Person(), slug = 'your-landlord-will-not-return-your-deposit', g = await db.one(`SELECT * FROM guides WHERE slug=$1`, [slug + '-te']); assert.equal(g.published, false); assert.equal((await db.one(`SELECT count(*)::int n FROM guides WHERE language='Telugu' AND NOT published`)).n, 5);
  assert.equal((await anon.get('/help/' + slug + '-te')).statusCode, 404); await anon.post('/language', { to: 'te', back: '/' }); assert.match((await anon.get('/help/' + slug)).body, /ఈ గైడ్ ఇంగ్లీషులో ఉంది/);
  const f = { title: g.title, subject: g.subject, summary: g.summary, body: g.body, sources: g.sources, language: 'Telugu', of: g.version_of, by: 'A Telugu speaker', due: soon(90), clean: '1', do: 'publish' }; assert.equal((await kiran.post('/office/guide/' + g.id, f)).statusCode, 303); assert.equal((await kiran.post(`/office/guide/${g.id}/check`, { do: 'approve', ck: ['0', '1', '2'] })).statusCode, 403); await approve(nisha, g.title);
  const b = (await anon.get('/help/' + slug)).body; assert.ok(b.includes(`/help/${slug}-te`)); assert.doesNotMatch(b, /ఈ గైడ్ ఇంగ్లీషులో ఉంది/); assert.ok((await new Person().get(`/help/${slug}-te`)).body.includes(`href="/help/${slug}"`));
});
test('a backup comes back even when a topic changed after its replies', async () => {
  await db.q(`UPDATE talks SET closed_at=now() WHERE parent_id IS NULL`); const f = join(process.env.DATA_DIR!, 'care.gz'), n = await backup(db, f), empty = await openDb('', true); try { assert.deepEqual(await restore(empty, f), Object.fromEntries(Object.entries(n).filter(x => x[1]))) } finally { await empty.close() }
});
test('the control room and office pages open in Telugu, and names stay as written', async () => {
  const nisha = await as('nisha'), kiran = await as('kiran'); for (const p of [nisha, kiran]) await p.post('/language', { to: 'te', back: '/' });
  const words = (b: string) => [...b.replace(/<(script|style|textarea)[\s\S]*?<\/\1>/g, '').replace(/<(\w+)[^>]*data-as-written[^>]*>[\s\S]*?<\/\1>/g, '').matchAll(/<(?:h1|h2|button|label|th|summary)[^>]*>([^<]+)</g)].map(x => x[1].trim()).filter(x => /[A-Za-z]{3}/.test(x) && !/[\u0C00-\u0C7F]/.test(x));
  for (const [p, l] of [[nisha, ['', '/threads', '/work', '/accounts', '/accounts/1', '/accounts/3?tab=work&days=all', '/accounts/12?tab=membership', '/accounts/3?tab=activity', '/accounts/3?tab=roles', '/responses?days=all', '/members', '/mail', '/openings', '/settings', '/health', '/old-members'].map(x => '/admin' + x)], [kiran, ['/office/content', '/office/offers', '/office/guide/new', '/office/post/new?kind=event', '/office/media/new?kind=photo', '/office/pages', '/office/people', '/office/access', '/office/experts', '/office/activity', '/office/complaints', '/office/tickets']]] as any) for (const u of l) {
    const r = await p.get(u); assert.equal(r.statusCode, 200, u); if (!/accounts\/\d/.test(u)) assert.match(r.body, /<h1[^>]*>[^<]*[\u0C00-\u0C7F]/, u); assert.deepEqual(words(r.body).filter(x => !/^(GST|Rupees|\[Sample\].*)$/.test(x)), [], u);
  }
});
