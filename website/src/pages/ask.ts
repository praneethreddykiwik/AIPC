import { sharePages, sharePart } from './share.ts';
import { h, raw, prose, sources, when, type Raw } from '../html.ts';
import { page, seal, options, back, str, isEmail, type App, type C } from '../web.ts';
import { subjects, states, languages, rules, config } from '../config.ts';
import * as Qn from '../questions.ts';
import { checkQuestionKey, questionKey } from '../auth.ts';
import { plane } from '../art.ts';
import type { Row } from '../db.ts';

const COOKIE = 'aipc_q';
const keys = (c: C) => (c.req.cookies[COOKIE] ?? '').split(',').filter(Boolean);
function remember(c: C, ref: string) {
  const k = questionKey(ref);
  c.reply.setCookie(COOKIE, [k, ...keys(c).filter(x => x !== k)].slice(0, 10).join(','), { path: '/', httpOnly: true, sameSite: 'lax', secure: config.secure, maxAge: 180 * 86400 });
}
/** A question opens for the person who asked it: by private link, or signed in with the same email. */
export async function mine(c: C, ref: string): Promise<Row> {
  const q = await Qn.find(c.db, ref);
  if (!q || !(c.user?.email === q.email || keys(c).some(k => k.startsWith(ref + '.') && checkQuestionKey(k) === ref))) throw new Qn.Oops('We could not open this question. Use the link in your email, or sign in with the email you used.', 404);
  return q;
}

function askPage(c: C, v: Record<string, any> = {}, error = '', urgent = false) {
  const { t, user: u } = c, known = !!(u?.name && u.email && u.phone && !v.email), val = (k: string, d = '') => v[k] ?? d;
  const step = (title: string, hint: string, body: Raw, last = false) => h`<fieldset class="step"><legend class="m a"><b>${t(title)}</b><span>${t(hint)}</span></legend><div class="fields">${body}${last ? '' : h`<button type="button" class="btn next" hidden>${t('Next')}</button>`}</div></fieldset>`;
  return page(c, { title: 'Ask a question', cls: 'talking', status: error ? 400 : 200, scripts: ['ask.js'], body: h`<div class="askwrap"><div class="asktop"><h1>${t('Ask a question')}</h1><p class="lead">${t('Whatever you are facing, you do not have to face it alone. Share your concern, and a professional will guide you with care.')}</p>${u ? '' : h`<div class="asas" role="group" aria-label="${t('How would you like to ask?')}"><span aria-current="true"><b>${t('Not a member')}</b>${rules.questionsFree ? t(`${rules.questionsFree} questions a month`) : t('No account needed')}</span><a href="/signin?next=/ask"><b>${t('I am a member')}</b>${t('Sign in first')}</a></div>`}<p class="sos"><a href="tel:112">112</a> ${t('In danger? Call 112 now. Do not wait for a reply here.')}</p></div>
${urgent ? h`<div class="note bad urgent" role="alert"><h2>Are you or someone else in danger right now?</h2><p>Your safety comes first. Please call for help now, because we cannot reply quickly enough in an emergency.</p><p><a class="btn" href="tel:112">Call 112</a> <a class="btn line" href="tel:181">Women helpline 181</a></p><p>If you are safe, you can still send your question at the bottom of this page.</p></div>` : ''}${error ? h`<p class="note bad" role="alert">${error}</p>` : ''}
<form class="chat gl ask" method="post" action="/ask" data-change="${t('Change')}" data-errors="${error || urgent ? '1' : ''}"><div class="ctop">${seal()}<div><b>${t('Your question')}</b><small>AIPC</small></div></div>
${step('How can we help you?', 'Please take your time and tell us in your own words. For your safety, leave out Aadhaar, bank and password details.', h`<label class="vh" for="body">${t('Your question')}</label><textarea id="body" name="body" rows="5" required minlength="15" maxlength="3000">${val('body')}</textarea><div class="hints" aria-live="polite" data-title="${t('These may already help')}"></div>`)}
${step('Help us find the right person for you', 'Your subject and place help us choose a professional who understands your situation.', h`<label>${t('Subject')}<select name="subject" required>${options(subjects, val('subject'), t('Choose'))}</select></label><label>${t('State')}<select name="state" required>${options(states, val('state', u?.state || 'Telangana'), '–')}</select></label><label>${t('District')}<input name="district" required maxlength="60" value="${val('district', u?.district)}"></label><label>${t('Mandal (optional)')}<input name="mandal" maxlength="60" value="${val('mandal')}"></label><label>${t('Reply in')}<select name="language">${options(languages, val('language', c.lang === 'te' ? 'Telugu' : 'English'))}</select></label>`)}
${known ? '' : h`${step('How may we reach you?', 'Your details stay private. The professional who answers does not see them.', h`<label>${t('Your name')}<input name="name" required maxlength="100" autocomplete="name" value="${val('name', u?.name)}"></label><label>${t('Email')}<input name="email" type="email" required maxlength="200" autocomplete="email" value="${val('email', u?.email)}"></label><label>${t('Phone')}<input name="phone" type="tel" required maxlength="16" autocomplete="tel" value="${val('phone', u?.phone)}"></label>`)}`}
${step('Before you send it', 'An expert will prepare your answer with care. Meanwhile, our members may share their experience.', h`<p class="note">${t('Members see your question without your name or contact details.')}</p><label class="tick"><input type="checkbox" name="private" value="1"${v.private ? raw(' checked') : ''}><span>${t('Keep my question private. Only the expert team will read it.')}</span></label><label class="tick"><input type="checkbox" name="agree" value="1" required${v.agree ? raw(' checked') : ''}><span>${t('I agree that AIPC may use these details to answer my question.')} <a href="/privacy" target="_blank">Privacy</a></span></label><label class="tick"><input type="checkbox" name="reuse" value="1"${v.reuse ? raw(' checked') : ''}><span>${t('Optional: my answer may help others after my personal details are removed.')}</span></label>${urgent ? raw('<input type="hidden" name="safe" value="1">') : ''}<button class="btn send">${t('Send question')}</button>`, true)}</form></div>` });
}

export function askPages(app: App) {
  app.get('/ask', c => { const q = c.req.query as any, s = str(q, 'subject'), st = str(q, 'state'); return askPage(c, { ...(subjects[s] ? { subject: s } : {}), ...(states.includes(st) ? { state: st, district: str(q, 'district', 60) } : {}) }) });
  app.post('/ask/start', (c, b) => askPage(c, { body: str(b, 'body', 3000) }));
  app.post('/ask', async (c, b) => {
    const v = { body: str(b, 'body', 3000), subject: str(b, 'subject'), state: str(b, 'state'), district: str(b, 'district', 60), mandal: str(b, 'mandal', 60), name: str(b, 'name', 100) || c.user?.name || '', email: (str(b, 'email') || c.user?.email || '').toLowerCase(), phone: (str(b, 'phone', 16) || c.user?.phone || '').replace(/[\s-]/g, ''), language: str(b, 'language'), agree: b.agree === '1', reuse: b.reuse === '1', private: b.private === '1' };
    const bad = v.body.length < 15 ? 'Please tell us a little more, so that we can guide you well.' : Qn.hasIdNumber(v.body) ? 'Please remove the long ID or card number from your question. We never need it.' : !subjects[v.subject] || !states.includes(v.state) || !v.district ? 'Please choose a subject and tell us where you live.' : !v.name ? 'Add your name.' : !isEmail(v.email) ? 'Check your email address.' : !/^(\+?91|0)?[6-9]\d{9}$/.test(v.phone) ? 'Check your phone number. It should have 10 digits.' : !v.agree ? 'Please agree that we may use these details to answer you.' : '';
    if (bad) return askPage(c, v, bad);
    if (Qn.soundsUrgent(v.body) && b.safe !== '1') return askPage(c, v, '', true);
    // Members have no limit. An urgent question always gets through.
    if (rules.questionsFree && !Qn.soundsUrgent(v.body) && !(c.user && await Qn.isMember(c.db, c.user.email))) {
      const sent = (await c.db.one(`SELECT count(*)::int n FROM questions WHERE lower(email)=$1 AND NOT urgent AND created_at>now()-interval '30 days'`, [v.email]))!.n;
      if (sent >= rules.questionsFree) return askPage(c, v, `You can send ${rules.questionsFree} questions in 30 days without membership, and you have used them. Our guides may help now. If you are a member, please sign in first.`);
    }
    // A pause shows its message here, with everything the person typed still in place.
    let q; try { q = await Qn.ask(c.db, { ...v, share: !v.private, userId: c.user && c.user.email === v.email ? c.user.id : undefined, language: languages.includes(v.language) ? v.language : 'English' }) } catch (e) { if (e instanceof Qn.Oops && e.code === 503) return askPage(c, v, e.message + ' In danger, call 112. For other official numbers, open Get help.'); throw e }
    remember(c, q.ref);
    return back(c, `/questions/${q.ref}?new=1`);
  });
  app.get('/q/:key', (c, _b, p) => { const ref = checkQuestionKey(p.key); if (!ref) throw new Qn.Oops('This link is not complete. Open it again from your email.', 404); remember(c, ref); return back(c, '/questions/' + ref) });

  app.get('/questions/:ref', async (c, _b, p) => {
    const q = await mine(c, p.ref);
    return show(c, q);
  });
  async function show(c: C, q: Row, error = '') {
    const { t } = c, log = await Qn.thread(c.db, q.id), member = await Qn.isMember(c.db, q.email), shared = await sharePart(c, q), talk = (await c.db.one(`SELECT count(*)::int n FROM talks r JOIN talks p ON p.id=r.parent_id WHERE p.question_id=$1`, [q.id]))!.n, room = !!(shared && await c.db.one(`SELECT 1 FROM talks WHERE question_id=$1`, [q.id]));
    const at = ({ new: 0, assigned: 1, waiting: 1, review: 2, answered: 3, solved: 3, closed: 3 } as any)[q.status], stops = ['Received', 'With an expert', 'Review', q.status === 'closed' ? 'Closed' : 'Answer ready'];
    const last = [...log].reverse().find(m => m.t === 'message' && m.kind === 'answer');
    const canMore = member || q.follow_ups < rules.followUpsFree;
    const reply = (label: string, action: string, rows = 3) => h`<form class="say col" method="post" action="/questions/${q.ref}/${action}"><label class="vh" for="r-${action}">${label}</label><textarea id="r-${action}" name="body" rows="${rows}" required maxlength="3000" placeholder="${label}"></textarea><button class="btn">${action === 'reply' ? 'Send reply' : t('I need more help')}</button></form>`;
    return page(c, { title: `${q.title} (${q.ref})`, cls: 'talking', error, status: error ? 400 : 200, body: h`<div class="askwrap thread${room ? ' duo' : ''}" data-live="/questions/${q.ref}/status" data-status="${q.status}.${log.length}.${talk}">${(c.req.query as any).new ? h`<p class="note good" role="status"><b>Thank you for trusting us with your concern.</b> Your reference is ${q.ref}. It is now with our expert team, and we aim to reply within about ${Math.ceil((rules.hoursToAssign + rules.hoursToAnswer) / 24)} days. We sent you an email with a private link to this page.</p>` : ''}
<h1 data-as-written>${q.title}</h1><p class="sub">${q.ref}, ${q.chapter} team</p>
<ol class="track" style="--at:${at}">${plane}${stops.map((s, i) => h`<li${i <= at ? raw(' class="on"') : ''}${i === at ? raw(' aria-current="step"') : ''}>${t(s)}</li>`)}</ol>
<div class="pair"><section class="chat gl" aria-label="Conversation"><div class="ctop">${seal()}<div><b>${t(Qn.statusText[q.status])}</b><small>Only you and the people helping you can read this</small></div></div>
<div class="log open">${log.map(m => m.t === 'event' ? h`<div class="m n">${m.body}</div>` : m.side === 'visitor' ? h`<div class="m u"><div data-as-written>${prose(m.body)}</div><time>${when(m.created_at)}</time></div>` : h`<div class="m a ${m.kind}">${m.kind === 'answer' ? h`<b>AIPC answered. Another professional reviewed it.</b>` : m.kind === 'clarify' ? h`<b>The professional has a question for you</b>` : m.kind === 'support' ? h`<b>A message from the support team</b>` : ''}<div data-as-written>${prose(m.body)}</div>${m.sources ? h`<p><b>Sources</b></p>${sources(m.sources)}` : ''}${m.kind === 'answer' ? h`<p class="fine">This is general guidance, not a decision on your case.</p>` : ''}<time>${when(m.created_at)}</time></div>`)}</div>
${q.status === 'waiting' ? reply('Write your reply', 'reply') : ''}
${q.status === 'answered' ? h`<div class="ask2"><h2>${t('Did this guidance help you?')}</h2><form method="post" action="/questions/${q.ref}/solved"><button class="btn ok">${t('Yes, solved')}</button></form></div>` : ''}
${['answered', 'solved'].includes(q.status) ? canMore ? h`<details class="more"${q.status === 'answered' && !error ? '' : raw(error ? ' open' : '')}><summary>${t('I need more help')}</summary>${reply('What would you like us to explain further?', 'more')}<p class="fine">${member ? 'You are a member, so you can ask as many follow-ups as you need.' : 'This uses the one follow-up included with your question. It goes back with its full history, so you need not repeat yourself.'}</p></details>` : h`<div class="more"><h2>Need to go further?</h2><p>You have used the follow-up included with this question. These may help you next.</p><p><a class="btn line" href="/help#official">Official services</a> <a class="btn line" href="/join">Verified membership</a></p></div>` : ''}</section>${room ? shared : ''}</div>
${['new', 'assigned', 'review'].includes(q.status) ? h`<p class="sub">You can close this page. We will email you when something changes.</p>` : ''}<details class="card sup"${q.help_at ? raw(' open') : ''}><summary>${t('Ask the support team')}</summary>${q.help_at ? h`<p class="note">${t('The support team has your message and will reply here.')}</p>` : ''}<form class="form" method="post" action="/questions/${q.ref}/support"><label>${t('What do you need?')}<textarea name="body" rows="3" required maxlength="2000" placeholder="${t('For example: it is taking too long, or I chose the wrong subject')}"></textarea></label><button class="btn line">${t('Send to support')}</button></form></details>${room ? '' : shared}<p class="sub"><a href="/complaints">Not satisfied with our response? Please tell us.</a></p></div>` });
  }
  const act = (name: string, fn: (c: C, q: Row, body: string) => Promise<unknown>) => app.post(`/questions/:ref/${name}`, async (c, b, p) => {
    const q = await mine(c, p.ref);
    try { await fn(c, q, str(b, 'body', 3000)) } catch (e) { if (e instanceof Qn.Oops) return show(c, (await Qn.find(c.db, q.ref))!, e.message); throw e }
    return back(c, '/questions/' + q.ref, 'sent');
  });
  act('reply', (c, q, b) => { if (Qn.hasIdNumber(b)) throw new Qn.Oops('Please remove the long ID or card number. We never need it.'); return Qn.visitorReply(c.db, q, b) });
  act('support', (c, q, b) => Qn.askSupport(c.db, q, b.slice(0, 2000)));
  sharePages(app, mine, show);
  act('solved', (c, q) => Qn.solved(c.db, q));
  act('more', (c, q, b) => Qn.needMore(c.db, q, b));
  app.get('/questions/:ref/status', async (c, _b, p) => { const q = await mine(c, p.ref); c.reply.header('Cache-Control', 'no-store'); return { status: `${q.status}.${(await Qn.thread(c.db, q.id)).length}.${(await c.db.one(`SELECT count(*)::int n FROM talks r JOIN talks p ON p.id=r.parent_id WHERE p.question_id=$1`, [q.id]))!.n}` } });
}
