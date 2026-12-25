import { h, prose, when, plural } from '../html.ts';
import { page, hero, options, back, str, need, num, isEmail, type App, type C } from '../web.ts';
import { config } from '../config.ts';
import { hasIdNumber, Oops, soundsUrgent } from '../questions.ts';
import { sendEmail } from '../email.ts';
import { audit } from './office.ts';
import { helperPages, helperReady, helperReply, type Turn } from '../helper.ts';

/**
 * Tickets for problems with the website itself: sign-in, payment, membership.
 * The button in the corner of every page opens the same steps as a chat, see public/support.js. Without scripts /support is a plain form.
 */
const other = 'Something else';
export const kinds: Record<string, [name: string, topics: string[]]> = {
  website: ['Website problem', ['A page shows an error', 'A page does not load', 'A button or form does not work', other]],
  signin: ['Sign-in', ['I did not get my code', 'My account is paused', 'I lost my second sign-in step', other]],
  payment: ['Payment', ['I paid, but nothing changed', 'I paid twice', 'I want a refund', other]],
  member: ['Membership', ['My application is waiting', 'I cannot open member pages', 'Renewal', other]],
  question: ['My question', ['No reply yet', 'I chose the wrong subject', 'I cannot open my question', other]],
  idea: ['Suggestion', ['An idea for the website', 'An idea for AIPC', other]],
};
const topicsOf = (k: string) => Object.hasOwn(kinds, k) ? kinds[k][1] : [];

export function supportPages(app: App) {
  const form = (c: C, v: Record<string, string> = {}, error = '') => page(c, { title: 'Website support', error, status: error ? 400 : 200, body: h`${hero('How can we help?', 'We are here to help with this website, sign-in, payment or membership. You will receive a ticket number.')}<form class="wrap narrow form" method="post" action="/support"><label>What is it about?<select name="kind" required>${options(Object.fromEntries(Object.entries(kinds).map(([k, x]) => [k, x[0]])), v.kind, 'Choose one')}</select></label><label>Your name<input name="name" required maxlength="100" autocomplete="name" value="${v.name ?? c.user?.name ?? ''}"></label><label>Email<input name="email" type="email" required maxlength="200" autocomplete="email" value="${v.email ?? c.user?.email ?? ''}"></label><label>Phone (optional)<input name="phone" type="tel" maxlength="16" autocomplete="tel" value="${v.phone ?? c.user?.phone ?? ''}"></label><label>What happened?<textarea name="body" rows="5" required minlength="10" maxlength="3000">${v.body ?? ''}</textarea></label><p class="fine">Please leave out passwords, codes and card numbers. For advice from a professional, <a href="/ask">ask a question</a> instead.</p><button class="btn">Send</button></form>` });
  app.get('/support', c => form(c));
  /** Everything the chat in the corner says, in the reader's language. */
  app.get('/support/steps', async c => {
    const { t, user: u } = c;
    const say = { title: 'Website support', hello: 'Hello. How may we help you today?', which: 'Which of these is closest to your concern?', what: 'We are sorry for the trouble. Please tell us what happened.', name: 'Your name', email: 'Email', phone: 'Phone (optional)', body: 'What happened?', hint: 'Leave out passwords, codes and card numbers.', send: 'Send', close: 'Close', back: 'Back', again: 'Start again', change: 'Change', about: 'You chose',
      done: 'Thank you. We have your request', ticket: 'Your ticket number', mail: 'We sent it to your email, and we will reply there.', bad: 'We are sorry, this could not be sent. Please try again.', advice: 'Need advice from a professional? Ask a question.', team: 'Our team replies by email', formhead: 'Send to our team',
      auto: 'Automatic replies and our team', write: 'Write your message', person: 'Send to our team', solved: 'This solved it', glad: 'We are glad to hear that. Please reach out whenever you need us.', wait: 'Writing a reply', down: 'The automatic reply is unavailable at the moment. Our team will be glad to help you.', busy: 'We have received many messages in a short time. Our team will be glad to help you by email.', note: 'Replies here come from an AI service and can be wrong. Please do not write private details.', privacy: 'Privacy' };
    return { ai: helperReady(), lang: c.lang, kinds: Object.entries(kinds).map(([id, [name, l]]) => ({ id, name: t(name), topics: l.map(x => ({ id: x, name: t(x) })) })), me: u?.email && u.name ? { name: u.name, email: u.email } : null, say: Object.fromEntries(Object.entries(say).map(([k, s]) => [k, t(s)])) };
  });
  /** One automatic reply. Nothing is saved here: the conversation stays in the visitor's browser tab. */
  app.post('/api/help', async (c, b) => {
    const kind = str(b, 'kind', 20), topic = str(b, 'topic', 80);
    const turns: Turn[] = (Array.isArray(b.turns) ? b.turns as any[] : []).filter(x => typeof x?.text === 'string' && x.text.trim()).slice(-10).map(x => ({ me: x.me === true, text: x.text.trim().slice(0, 1000) }));
    const mine = turns.filter(x => x.me), last = turns.at(-1);
    if (!last?.me) { c.reply.code(400); return { error: c.t('Write your message') } }
    if (mine.some(x => hasIdNumber(x.text))) { c.reply.code(400); return { error: c.t('Please remove the long ID or card number. We never need it.') } }
    if (soundsUrgent(last.text)) return { text: c.t('If you are in danger, call 112 now. This page is only for problems with the website.'), links: [] };
    const about = [Object.hasOwn(kinds, kind) ? kinds[kind][0] : '', topicsOf(kind).includes(topic) ? topic : ''].filter(Boolean).join(', ');
    const r = await helperReply(turns, c.lang === 'te', about, c.user?.name ? [c.user.name] : [], c.t);
    if (!r) { c.reply.code(503); return { error: c.t('The automatic reply is unavailable at the moment. Our team will be glad to help you.') } }
    return { text: r.text, links: r.links.map(url => ({ url, name: c.t(helperPages[url]) })) };
  });
  app.post('/support', async (c, b) => {
    const v = { kind: str(b, 'kind', 20), topic: str(b, 'topic', 80), name: str(b, 'name', 100) || c.user?.name || '', email: (str(b, 'email') || c.user?.email || '').toLowerCase(), phone: str(b, 'phone', 16), body: str(b, 'body', 3000) }, chat = b.chat === '1';
    const bad = !Object.hasOwn(kinds, v.kind) ? 'Choose what it is about.' : !v.name ? 'Add your name.' : !isEmail(v.email) ? 'Check your email address.' : v.body.length < 10 ? 'Please tell us a little more, so that we can guide you well.' : hasIdNumber(v.body) ? 'Please remove the long ID or card number. We never need it.' : soundsUrgent(v.body) ? 'If you are in danger, call 112 now. This page is only for problems with the website.' : '';
    if (bad) { if (!chat) return form(c, v, bad); c.reply.code(400); return { error: c.t(bad) } }
    const ref = await c.db.tx(async t => {
      const r = (config.demo ? 'T-DEMO-' : 'T-') + String((await t.one(`SELECT nextval('ref_seq') n`))!.n).padStart(4, '0');
      await t.q(`INSERT INTO tickets(ref,kind,topic,name,email,phone,body) VALUES($1,$2,$3,$4,$5,$6,$7)`, [r, v.kind, topicsOf(v.kind).includes(v.topic) ? v.topic : '', v.name, v.email, v.phone, v.body]);
      await sendEmail(t, v.email, `Your support ticket is ${r}`, `Hello ${v.name},\n\nThank you for writing to us, and we are sorry for the trouble. Your ticket number is ${r}. The support team will reply by email.`);
      for (const s of await t.q(`SELECT DISTINCT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='support'`)) await sendEmail(t, s.email, `New support ticket ${r}: ${kinds[v.kind][0]}`, 'Open the support desk to read it and reply.', '/office/tickets', 'Open the support desk');
      return r;
    });
    if (chat) return { ref };
    return page(c, { title: 'Ticket sent', body: h`${hero('Thank you. We have your request', `Your ticket number is ${ref}. We sent it to your email, and we will reply there.`)}` });
  });

  // ---------- Support desk ----------
  const desk = async (c: C, error = '') => {
    need(c, 'tickets');
    const f = c.req.query as any, kind = Object.hasOwn(kinds, f.kind ?? '') ? f.kind : '', done = f.show === 'done';
    const l = await c.db.q(`SELECT x.*,u.name handler FROM tickets x LEFT JOIN users u ON u.id=x.handled_by WHERE ($1='' OR x.kind=$1) AND (x.status='closed')=$2 ORDER BY CASE WHEN $2 THEN -x.id ELSE x.id END LIMIT 100`, [kind, done]);
    return page(c, { title: 'Support tickets', area: 'team', error, status: error ? 400 : 200, body: h`<h1>Support tickets</h1><p class="lead">Problems with the website, sign-in, payment and membership. The oldest comes first. Your reply goes to the person by email.</p><form class="filters" action="/office/tickets"><label>About<select name="kind">${options(Object.fromEntries(Object.entries(kinds).map(([k, x]) => [k, x[0]])), kind, 'Everything')}</select></label><label>Show<select name="show">${options({ open: 'To answer', done: 'Finished' }, done ? 'done' : 'open')}</select></label><button class="btn line">Show</button></form>
${l.length ? h`<p>${plural(l.length, 'ticket')}</p>${l.map(x => h`<article class="card form"><div class="qrow"><h2>${kinds[x.kind]?.[0] ?? x.kind}</h2><span class="tag ${done ? 'solved' : 'late'}">${done ? 'Finished' : x.reply ? 'Waiting for the person' : 'To answer'}</span></div><p>${x.ref}, ${when(x.created_at)}${x.topic ? h`. ${x.topic}` : ''}</p><p data-as-written>${x.name}, <a href="mailto:${x.email}">${x.email}</a>${x.phone ? `, ${x.phone}` : ''}</p><div data-as-written>${prose(x.body)}</div>${x.reply ? h`<div class="note"><b>${x.handler} replied:</b> <span data-as-written>${x.reply}</span></div>` : ''}${done ? '' : h`<form class="form" method="post" action="/office/tickets/${x.id}"><label>Your reply<textarea name="reply" rows="3" maxlength="2000"></textarea></label><div class="row"><button class="btn" name="do" value="close">Send reply and finish</button><button class="btn line" name="do" value="keep">Send reply and keep open</button></div></form>`}</article>`)}` : h`<div class="empty"><h2>No tickets here</h2></div>`}` });
  };
  app.get('/office/tickets', c => desk(c));
  app.post('/office/tickets/:id', async (c, b, p) => {
    const u = need(c, 'tickets'), reply = str(b, 'reply', 2000), close = b.do !== 'keep'; if (reply.length < 5) return desk(c, 'Write a reply first.');
    await c.db.tx(async t => {
      const x = await t.one(`UPDATE tickets SET reply=$2,handled_by=$3,status=$4,updated_at=now() WHERE id=$1 AND status='open' RETURNING *`, [num(p.id), reply, u.id, close ? 'closed' : 'open']); if (!x) throw new Oops('Someone has already finished this ticket.', 409);
      await sendEmail(t, x.email, `Our reply to your ticket ${x.ref}`, `Hello ${x.name},\n\n${reply}`); await audit(t, u.id, close ? 'finished ticket' : 'answered ticket', x.ref);
    });
    return back(c, '/office/tickets', 'sent');
  });

  // ---------- Donations: test only until AIPC has a payment account ----------
  const amounts = [100, 500, 1000, 5000];
  app.get('/donate', c => page(c, { title: 'Donate', body: h`${hero('Support our work', 'Your contribution helps professionals reach more people who need guidance.')}<div class="wrap read"><div>${config.demo ? h`<p class="note"><b>This is a test page.</b> No money is taken and nothing is saved.</p><form class="form" method="post" action="/donate"><fieldset class="amts"><legend>Choose an amount</legend>${amounts.map((a, i) => h`<label class="tick"><input type="radio" name="amount" value="${a}"${i === 1 ? ' checked' : ''} required><span>₹${a.toLocaleString('en-IN')}</span></label>`)}</fieldset><button class="btn gold">Make a test donation</button></form>` : h`<div class="empty"><h2>Donations are not open yet</h2><p>If someone asks you for money in our name, do not pay. Tell us.</p></div>`}</div><aside><div class="card"><h2>Our assurance</h2><p>A donation never influences the guidance you receive, or how soon it reaches you.</p></div><div class="card"><h2>Has someone asked you for money?</h2><p>This website does not collect real donations yet. Please do not pay.</p><a href="/complaints">Report it</a></div></aside></div>` }));
  app.post('/donate', async (c, b) => {
    if (!config.demo) throw new Oops('Donations are not open yet.', 403);
    const a = num(b.amount); if (!amounts.includes(a)) throw new Oops('Choose an amount.');
    return page(c, { title: 'Test donation', body: h`${hero('The test worked', `You chose ₹${a.toLocaleString('en-IN')}. No money was taken.`, h`<a class="btn" href="/">Back to the home page</a>`)}` });
  });
}
