import test from 'node:test';
import assert from 'node:assert/strict';
import { app, as, db, Person, Q, send } from './help.ts';

const { rules, config } = await import('../src/config.ts'), { tidy } = await import('../src/helper.ts');
const mail = (to: string, like = '%') => db.q(`SELECT * FROM emails WHERE to_email=$1 AND subject LIKE $2 ORDER BY id`, [to, like]);
const T = { kind: 'payment', topic: 'I paid twice', name: 'Test Person', email: 'person@demo.test', phone: '', body: 'I paid twice for one membership.' };

test('support: anyone gets a ticket number, and the team answers by email', async () => {
  const p = new Person(), steps = JSON.parse((await p.get('/support/steps')).body); assert.equal(steps.me, null); assert.ok(steps.kinds.length >= 6 && steps.kinds.every((k: any) => k.name && k.topics.length));
  const r = await p.post('/support', { ...T, chat: '1' }), { ref } = JSON.parse(r.body); assert.match(ref, /^T-DEMO-\d+$/); assert.equal((await mail(T.email, '%' + ref)).length, 1); assert.equal((await mail('dev@demo.test', `%${ref}%`)).length, 1);
  assert.match((await p.post('/support', T)).body, /T-DEMO-\d+/, 'works without scripts');
  for (const bad of [{ kind: '__proto__' }, { email: 'x' }, { body: 'short' }, { body: 'My card is 4111 1111 1111 1111 please help' }, { body: 'My husband hits me and I am afraid' }]) { const x = await p.post('/support', { ...T, ...bad, chat: '1' }); assert.equal(x.statusCode, 400); assert.ok(JSON.parse(x.body).error) }
  const dev = await as('dev'), t = await db.one(`SELECT id FROM tickets WHERE ref=$1`, [ref]); assert.match((await dev.get('/office/tickets?kind=payment')).body, new RegExp(ref)); assert.equal((await (await as('priya')).post('/office/tickets/' + t.id, { reply: 'Hello there' })).statusCode, 403);
  assert.equal((await dev.post('/office/tickets/' + t.id, { reply: 'We are checking it.', do: 'keep' })).statusCode, 303); assert.equal((await dev.post('/office/tickets/' + t.id, { reply: 'It is refunded.', do: 'close' })).statusCode, 303); assert.equal((await dev.post('/office/tickets/' + t.id, { reply: 'Once more.' })).statusCode, 409);
  assert.equal((await mail(T.email, `Our reply%${ref}`)).length, 2); assert.match((await dev.get('/office/tickets?show=done')).body, new RegExp(ref));
});
test('the ticket text is shown as text', async () => { await new Person().post('/support', { ...T, name: '<b>x</b>', body: '<script>alert(1)</script> does not load' }); const b = (await (await as('dev')).get('/office/tickets')).body; assert.ok(!b.includes('<script>alert(1)')); assert.ok(b.includes('&lt;script&gt;alert(1)')) });
test('a non-member can send two questions in 30 days, a member has no limit, and urgent ones always get through', async () => {
  rules.questionsFree = 2;
  try {
    const p = new Person(), f = { email: 'limit@demo.test' }; await send(p, f); await send(p, f);
    const r = await p.post('/ask', { ...Q, ...f }); assert.equal(r.statusCode, 400); assert.match(r.body, /You can send 2 questions in 30 days/); assert.match(r.body, /My landlord wants me/, 'the text is kept');
    await send(p, { ...f, body: 'My husband hits me and I am afraid tonight.', safe: '1' });
    const ravi = await as('ravi'); for (let i = 0; i < 3; i++) await send(ravi, { email: 'ravi@demo.test' });
  } finally { rules.questionsFree = 0 }
});
test('a signed-in person is not asked for contact details again', async () => {
  await db.q(`UPDATE users SET phone='9876543210' WHERE email='asha@demo.test'`); const asha = await as('asha'), b = (await asha.get('/ask')).body; assert.doesNotMatch(b, /name="(email|phone|name)"/); assert.match((await new Person().get('/ask')).body, /name="phone"/);
  const { name, email, phone, ...rest } = Q, r = await asha.post('/ask', rest); assert.equal(r.statusCode, 303); assert.equal((await db.one(`SELECT email FROM questions WHERE ref=$1`, [r.headers.location.match(/DEMO-\d+/)[0]])).email, 'asha@demo.test'); void name; void email; void phone;
});
test('the community sees a new question without private details, unless it is private or urgent', async () => {
  const p = new Person(), body = 'I am Zubeda Unique and my landlord wants me to leave. Call 9876543210 or zubeda@demo.test.', { ref } = await send(p, { name: 'Zubeda Unique', email: 'zubeda@demo.test', body });
  const talk = (r: string) => db.one(`SELECT t.* FROM talks t JOIN questions q ON q.id=t.question_id WHERE q.ref=$1`, [r]), t = await talk(ref); assert.equal(t.author_id, null); for (const x of ['Zubeda', '9876543210', 'zubeda@']) assert.ok(!(t.title + t.body).includes(x), x);
  const ravi = await as('ravi'), at = '/members/' + t.id, seen = (await ravi.get(at)).body; assert.match(seen, /The person who asked/); for (const x of ['Zubeda', ref]) assert.ok(!seen.includes(x)); assert.match((await ravi.get('/members')).body, new RegExp(`/members/${t.id}"`));
  for (const x of ['Read your agreement first.', 'Keep every receipt.']) assert.equal((await ravi.post(at, { body: x })).statusCode, 303); assert.equal((await mail('zubeda@demo.test', 'A member replied%')).length, 1, 'one email an hour at most');
  const mine = (await p.get('/questions/' + ref)).body; assert.match(mine, /Keep every receipt/); assert.equal((await p.post(`/questions/${ref}/members/reply`, { body: 'Thank you both.' })).statusCode, 303); assert.match((await ravi.get(at)).body, /Thank you both/);
  assert.equal((await new Person().get('/questions/' + ref)).statusCode, 404); assert.equal((await new Person().post(`/questions/${ref}/members/stop`)).statusCode, 404);
  // The office can hide a topic that has no account behind it.
  const kiran = await as('kiran'); assert.equal((await kiran.post('/office/talks/' + t.id, { do: 'hide', why: 'It shows where the person lives' })).statusCode, 303); assert.equal((await mail('zubeda@demo.test', 'We hid%')).length, 1);
  const kept = await send(undefined, { private: '1' }); assert.equal(await talk(kept.ref), undefined);
  const urgent = await send(undefined, { body: 'My husband hits me and I am afraid tonight.', safe: '1' }); assert.equal(await talk(urgent.ref), undefined);
});
test('after sending, the page says who has the question and when to expect a reply', async () => { const p = new Person(), r = await p.post('/ask', Q); assert.match((await p.get(r.headers.location)).body, /now with our expert team, and we aim to reply within about \d+ days/) });
test('donations are a test page only', async () => { const p = new Person(); assert.match((await p.get('/donate')).body, /This is a test page/); assert.match((await p.post('/donate', { amount: '500' })).body, /No money was taken/); assert.equal((await p.post('/donate', { amount: '7' })).statusCode, 400); void app });

const chat = (p: Person, turns: any[], over = {}) => app.inject({ method: 'POST', url: '/api/help', headers: { host: 'site.test', origin: 'http://site.test', cookie: Object.entries(p.jar).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ') }, payload: { kind: 'signin', topic: 'I did not get my code', turns, ...over } });
/** Stands in for Groq, so the tests never call the real service. */
const groq = async (reply: any, run: (sent: any[]) => Promise<void>) => {
  const real = globalThis.fetch, say = console.error, sent: any[] = []; config.groqKey = 'test-key'; console.error = () => {};
  globalThis.fetch = (async (url: any, o: any) => { sent.push({ url: String(url), key: o.headers.Authorization, ...JSON.parse(o.body) }); if (reply instanceof Error) throw reply; return typeof reply === 'number' ? new Response('{}', { status: reply }) : Response.json({ choices: [{ message: { content: reply } }] }) }) as any;
  try { await run(sent) } finally { globalThis.fetch = real; console.error = say; config.groqKey = '' }
};
test('the chat replies in the language the person types', async () => groq('Open /\u200Baccount/verification now.', async sent => {
  const p = new Person(), r = JSON.parse((await chat(p, [{ me: true, text: 'No code came' }, { me: false, text: 'Hello' }, { me: true, text: 'కోడ్ రాలేదు' }])).body);
  assert.match(sent[0].messages[0].content, /Reply in Telugu/); assert.deepEqual(r.links.map((x: any) => x.url), ['/account/verification'], 'hidden characters do not break a link');
  await chat(p, [{ me: true, text: 'कोड नहीं आया' }]); assert.match(sent[1].messages[0].content, /Reply in Hindi/);
  await chat(p, [{ me: true, text: 'No code came' }]); assert.match(sent[2].messages[0].content, /Reply in the language the person writes in/);
}));
test('no page names the AI company', async () => { const p = new Person(); for (const u of ['/support/steps', '/privacy', '/support', '/']) { const r = await p.get(u); assert.equal(r.statusCode, 200, u); assert.doesNotMatch(r.body, /groq/i, u) } });
test('every focus area turns to its own photo', async () => { const p = new Person(), l = [...(await p.get('/')).body.matchAll(/src="(\/static\/fields\/[^"]+)"/g)].map(m => m[1]); assert.equal(new Set(l).size, 18); for (const u of l) assert.equal((await p.get(u)).statusCode, 200, u) });
test('the chat works without a Groq key and says so', async () => { const p = new Person(); assert.equal(JSON.parse((await p.get('/support/steps')).body).ai, false); assert.equal((await chat(p, [{ me: true, text: 'No code came' }])).statusCode, 503) });
test('with a key, the chat replies, hides private details and gives only our own links', async () => groq('Check your spam folder. Then ask again at /signin or see https://evil.example/x and /made-up.', async sent => {
  const asha = await as('asha'), steps = await asha.get('/support/steps'); assert.equal(JSON.parse(steps.body).ai, true); assert.ok(!steps.body.includes('test-key'));
  const { name } = await db.one(`SELECT name FROM users WHERE email='asha@demo.test'`), r = JSON.parse((await chat(asha, [{ me: true, text: `I am ${name}, 9876543210, asha@demo.test. No code came.` }, { me: false, text: 'Hello' }, { me: true, text: 'Still nothing' }])).body);
  assert.match(r.text, /spam folder/); assert.ok(!/evil|made-up/.test(r.text)); assert.deepEqual(r.links, [{ url: '/signin', name: 'Sign in' }]);
  const x = sent[0], all = JSON.stringify(x.messages); assert.equal(x.url, 'https://api.groq.com/openai/v1/chat/completions'); assert.equal(x.key, 'Bearer test-key'); assert.equal(x.model, 'openai/gpt-oss-120b'); assert.match(x.messages[0].content, /I did not get my code/); assert.deepEqual(x.messages.map((m: any) => m.role), ['system', 'user', 'assistant', 'user']);
  for (const no of [name, '9876543210', 'asha@']) assert.ok(!all.includes(no), no);
}));
test('danger, ID numbers and empty messages never reach Groq', async () => groq('ok', async sent => {
  const p = new Person(); assert.match(JSON.parse((await chat(p, [{ me: true, text: 'My husband hits me and I am afraid' }])).body).text, /112/);
  for (const t of [[{ me: true, text: 'My card is 4111 1111 1111 1111' }], [{ me: true, text: ' ' }], [{ me: false, text: 'x' }], 'x']) assert.equal((await chat(p, t as any)).statusCode, 400);
  assert.equal(sent.length, 0);
}));
test('when Groq fails, the chat offers our team', async () => { for (const bad of [401, 429, 500, '', new Error('timeout')]) await groq(bad, async () => { const r = await chat(new Person(), [{ me: true, text: 'No code came' }]); assert.equal(r.statusCode, 503); assert.match(JSON.parse(r.body).error, /Our team will be glad to help/) }) });
test('replies are cleaned to plain words', () => { assert.deepEqual(tidy('**Go** to [sign in](/signin).\n1. Try `/signin/backup`'), { text: 'Go to sign in “Sign in”.\n1. Try “Use a backup code”', links: ['/signin', '/signin/backup'] }) });
test('AIPC asked us never to use the word "free" on the website', async () => {
  const p = new Person(), asha = await as('asha');
  for (const [who, urls] of [[p, ['/', '/about', '/story', '/ask', '/join', '/donate', '/contact', '/help', '/schemes', '/outside-help', '/companies', '/updates', '/gallery', '/leaders', '/chapters', '/professions', '/professions/lawyer', '/policy', '/learn', '/support', '/complaints', '/respect', '/signin', '/search?q=rent', '/help/papers-you-may-need-for-gst-registration', '/help/your-landlord-will-not-return-your-deposit']], [asha, ['/profile', '/account', '/account/questions', '/account/roles', '/account/events', '/account/verification']]] as const)
    for (const u of urls) { const r = await who.get(u); assert.equal(r.statusCode, 200, u); assert.doesNotMatch(r.body.replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]+>/g, ' '), /\bfree\b/i, u) }
});
test('visitors do not see our draft notes, and the office still does', async () => {
  const { withoutNotes } = await import('../src/site.ts'), p = new Person(), text = (b: string) => b.replace(/<[^>]+>/g, ' ');
  assert.equal(withoutNotes('One.\n\n## Empty\n\n[Rules to come.]\n\n## Kept\n\n[A link](/a)\n\n[Draft.]'), 'One.\n\n## Kept\n\n[A link](/a)');
  for (const u of ['/about', '/privacy', '/terms', '/respect', '/accessibility', '/contact', '/leaders', '/', '/search?q=draft']) assert.doesNotMatch(text((await p.get(u)).body), /\[(Draft|Refund)/, u);
  assert.match((await (await as('kiran')).get('/office/pages/terms')).body, /\[Draft\./);
});
test('links in saved emails still work after the site gets a new address', async () => {
  const { pageOf } = await import('../src/email.ts');
  assert.equal(pageOf('https://old.example.com/q/DEMO-1.abc?x=1'), '/q/DEMO-1.abc?x=1'); assert.equal(pageOf('https://old.example.com//evil.example'), '/evil.example'); assert.equal(pageOf(''), '');
  const m = await db.one(`INSERT INTO emails(to_email,subject,body,link,link_label,status) VALUES('asha@demo.test','Old address','Hello','https://old-address.example.com/account/membership','Open','demo') RETURNING id`);
  assert.match((await new Person().get('/role-access/inbox')).body, /class="btn" href="\/account\/membership"/);
  assert.equal((await (await as('asha')).post(`/account/messages/${m.id}/open`)).headers.location, '/account/membership');
});
