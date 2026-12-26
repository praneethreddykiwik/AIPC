import { h, raw, prose, day, when, plural } from '../html.ts';
import { page, options, back, str, need, num, type App, type C } from '../web.ts';
import { subjects } from '../config.ts';
import { hasIdNumber, isMember, Oops, openLink } from '../questions.ts';
import { may } from '../access.ts';
import { redact } from '../assist.ts';
import { rank, wordsOf } from '../site.ts';
import { sendEmail } from '../email.ts';
import { audit } from './office.ts';
import { canOffer, kinds, offerStatus } from './offers.ts';
import { has, type User } from '../auth.ts';
import type { Q, Row } from '../db.ts';

/** What members may see about each other is their own choice, made in the profile. */
const author = `CASE WHEN t.asker THEN 'The person who asked' WHEN u.show_name AND u.name<>'' THEN u.name ELSE 'A member' END who, CASE WHEN t.asker THEN '' ELSE u.profession END profession, CASE WHEN u.show_district AND NOT t.asker THEN u.district ELSE '' END place`;
const by = (x: Row) => [x.who, x.profession, x.place].filter(Boolean).join(', ');

/** Members and the people who look after the discussions. Other team roles do not open this door. */
async function inside(c: C): Promise<{ u: User; mod: boolean }> {
  const u = need(c), mod = may(u, 'moderate');
  if (!mod && !await isMember(c.db, u.email)) throw new Oops('This room is for verified members. The open community is for everyone.', 403);
  return { u, mod };
}
/** Private details never go into a discussion, whoever wrote them. */
export function clean(body: string, least: number) {
  if (body.length < least) throw new Oops('Write a little more.');
  if (hasIdNumber(body) || redact(body) !== body) throw new Oops('Please remove phone numbers, emails, names and ID numbers. Other members can read this.');
}
export const writers = (t: Q) => t.q(`SELECT DISTINCT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role IN('office','admin')`);

/** Report, appeal and delete work the same in the members' room and in the open community. A post of one never answers in the other. */
export function postActions(app: App, base: '/members' | '/community', open: boolean, enter: (c: C) => User | Promise<User>, topic: (c: C, id: number, error?: string) => unknown) {
  app.post(base + '/:id/report', async (c, b, p) => {
    const u = await enter(c), id = num(p.id), why = str(b, 'why', 300); if (why.length < 5) return topic(c, id, 'Tell us what is wrong with the post.');
    await c.db.tx(async t => {
      // The post must belong to the topic in the address.
      const x = await t.one(`SELECT * FROM talks WHERE id=$1 AND open=$3 AND (id=$2 OR parent_id=$2) FOR UPDATE`, [num(b.post), id, open]); if (!x || x.hidden_at || x.author_id === u.id) throw new Oops('This post cannot be reported.', 409);
      const before = await t.one(`SELECT 1 FROM flags WHERE talk_id=$1 AND closed_at IS NULL`, [x.id]);
      await t.q(`INSERT INTO flags(talk_id,user_id,reason) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, [x.id, u.id, why]);
      // In the open community three people together take a post out of sight until the office reads it. Once the office has said it can stay, it stays.
      if (open) await t.q(`UPDATE talks SET held=true WHERE id=$1 AND (SELECT count(*) FROM flags WHERE talk_id=$1 AND closed_at IS NULL)>=3 AND NOT EXISTS(SELECT 1 FROM flags WHERE talk_id=$1 AND closed_at IS NOT NULL)`, [x.id]);
      if (!before) for (const w of await writers(t)) await sendEmail(t, w.email, open ? 'Someone reported a community post' : 'A member reported a post', 'Please read it and decide if it can stay.', '/office/talks', 'Open the discussion desk');
    });
    return back(c, open && num(b.post) === id ? base : base + '/' + id, 'reported');
  });
  app.post(base + '/:id/appeal', async (c, b, p) => {
    const u = await enter(c), id = num(p.id), why = str(b, 'why', 600); if (why.length < 5) return topic(c, id, 'Tell us why you think this was wrong.');
    const x = await c.db.one(`UPDATE talks SET appeal=$3,appealed_at=now() WHERE id=$1 AND author_id=$2 AND open=$5 AND hidden_at IS NOT NULL AND appealed_at IS NULL AND (id=$4 OR parent_id=$4) RETURNING id`, [num(b.post), u.id, why, id, open]);
    if (!x) throw new Oops('You have already appealed this once.', 409);
    return back(c, base + '/' + id, 'sent');
  });
  app.post(base + '/:id/delete', async (c, b, p) => {
    const u = await enter(c), id = num(p.id), x = await c.db.one(`SELECT id,parent_id,(SELECT count(*)::int FROM talks r WHERE r.parent_id=t.id OR r.reply_to=t.id) n FROM talks t WHERE id=$1 AND author_id=$2 AND open=$4 AND hidden_at IS NULL AND NOT held AND (id=$3 OR parent_id=$3)`, [num(b.post), u.id, id, open]);
    if (!x) throw new Oops('You can delete only your own posts.', 403);
    // Other people's replies stay readable, so a topic with replies keeps its place without its text.
    if (x.n) await c.db.q(`UPDATE talks SET body='The author deleted this text.',title=CASE WHEN asker THEN 'A question that was taken back' WHEN open AND parent_id IS NULL THEN 'Deleted topic' ELSE title END,closed_at=now() WHERE id=$1`, [x.id]); else await c.db.q(`DELETE FROM talks WHERE id=$1`, [x.id]);
    return back(c, x.parent_id || x.n ? base + '/' + id : base, 'removed');
  });
}

export function memberPages(app: App) {
  app.get('/members', async c => {
    const { mod } = await inside(c), f = c.req.query as any, text = str(f, 'q', 200), sub = subjects[f.subject] ? f.subject : '', ask = f.ask === '1';
    const [l, shared] = await Promise.all([
      c.db.q(`SELECT t.id,t.title,t.subject,t.body,t.created_at,t.closed_at,t.asker,${author},(SELECT count(*)::int FROM talks r WHERE r.parent_id=t.id AND r.hidden_at IS NULL) n,(SELECT max(created_at) FROM talks r WHERE r.parent_id=t.id AND r.hidden_at IS NULL) last,(SELECT string_agg(r.body,' ') FROM talks r WHERE r.parent_id=t.id AND r.hidden_at IS NULL) said FROM talks t LEFT JOIN users u ON u.id=t.author_id WHERE t.parent_id IS NULL AND NOT t.open AND t.hidden_at IS NULL AND ($1='' OR t.subject=$1) AND (NOT $2 OR t.asker) ORDER BY coalesce((SELECT max(created_at) FROM talks r WHERE r.parent_id=t.id AND r.hidden_at IS NULL),t.created_at) DESC LIMIT 300`, [sub, ask]),
      // Answers people agreed to share, after a second person cleaned and approved them as guides.
      c.db.q(`SELECT slug,title,subject,summary,body FROM guides WHERE published AND review_due>now() AND from_question IS NOT NULL AND ($1='' OR subject=$1) ORDER BY updated_at DESC LIMIT 200`, [sub]),
    ]);
    const w = wordsOf(text), topics = text ? rank(l, w, x => [x.title, x.body, x.said ?? '']) : l, answers = text ? rank(shared, w, x => [x.title, x.summary, x.body]) : shared.slice(0, 4);
    return page(c, { title: 'Members’ discussions', area: 'account', body: h`<h1>Members’ discussions</h1><p class="lead">Talk with other professionals. Help people while an expert prepares their answer. Nothing here is checked advice from AIPC.</p><p>Only verified members can read this. For conversations with everyone, visit the <a href="/community">Community</a>.</p>
<form class="find" action="/members"><input name="q" value="${text}" maxlength="200" aria-label="Search discussions and shared answers" placeholder="Search discussions and shared answers"><button class="btn">Search</button></form>
<nav class="pills" aria-label="Subjects"><a href="/members"${sub || ask ? '' : raw(' aria-current="true"')}>All</a><a href="/members?ask=1"${ask ? raw(' aria-current="true"') : ''}>People who need help</a>${Object.entries(subjects).map(([k, t]) => h`<a href="/members?subject=${k}${text ? '&q=' + encodeURIComponent(text) : ''}"${k === sub ? raw(' aria-current="true"') : ''}>${t}</a>`)}</nav>
<p><a class="btn" href="/members/new">Start a topic</a>${mod ? h` <a class="btn line" href="/office/talks">Discussion desk</a>` : ''}</p>
${answers.length ? h`<h2>Shared answers</h2><div class="grid two2">${answers.slice(0, 12).map(a => h`<a class="card link" href="/help/${a.slug}"><small>${subjects[a.subject]}</small><h3>${a.title}</h3><p>${a.summary}</p></a>`)}</div>` : ''}
<h2>Conversations</h2>${topics.length ? topics.slice(0, 50).map(x => h`<a class="card link qrow" href="/members/${x.id}"><div>${x.asker ? h`<small>Someone needs help</small>` : ''}<h3 data-as-written>${x.title}</h3><p>${by(x)}. ${subjects[x.subject]}. Last post ${when(x.last ?? x.created_at)}.</p></div><span class="tag">${x.closed_at ? 'Closed' : plural(x.n, 'reply', 'replies')}</span></a>`) : h`<div class="empty"><h2>${text ? 'Nothing found' : 'No topics yet'}</h2><p>Start one. Ask what other professionals would do.</p></div>`}` });
  });
  const compose = (c: C, v: Record<string, string> = {}, error = '') => page(c, { title: 'Start a topic', area: 'account', error, status: error ? 400 : 200, body: h`<p><a href="/members">Back to members’ discussions</a></p><h1>Start a topic</h1><p class="lead">Need help with your own problem? <a href="/ask">Ask a private question</a> instead.</p><form class="card form" method="post"><label>Title<input name="title" required minlength="8" maxlength="140" value="${v.title}"></label><label>Subject<select name="subject" required>${options(subjects, v.subject, 'Choose')}</select></label><label>Your message<textarea name="body" rows="7" required maxlength="4000">${v.body}</textarea></label><p class="fine">Other members see your profession. They see your name and district only if you chose that in your <a href="/account/profile">profile</a>. Leave out anything that shows who a client is.</p><button class="btn">Post</button></form>` });
  app.get('/members/new', async c => { await inside(c); return compose(c) });
  app.post('/members/new', async (c, b) => {
    const { u } = await inside(c), v = { title: str(b, 'title', 140), subject: str(b, 'subject'), body: str(b, 'body', 4000) };
    try { clean(v.body, 20); clean(v.title, 8); if (!subjects[v.subject]) throw new Oops('Choose a subject.') } catch (e) { if (e instanceof Oops) return compose(c, v, e.message); throw e }
    const t = await c.db.one(`INSERT INTO talks(title,subject,author_id,body) VALUES($1,$2,$3,$4) RETURNING id`, [v.title, v.subject, u.id, v.body]);
    return back(c, '/members/' + t!.id, 'sent');
  });
  const topic = async (c: C, id: number, error = '', typed = '') => {
    const { u, mod } = await inside(c), l = await c.db.q(`SELECT t.*,${author},EXISTS(SELECT 1 FROM flags f WHERE f.talk_id=t.id AND f.user_id=$2) flagged FROM talks t LEFT JOIN users u ON u.id=t.author_id WHERE t.id=$1 OR t.parent_id=$1 ORDER BY t.id`, [id, u.id]), top = l.find(x => x.id === id);
    if (!top || top.open || top.parent_id || (top.hidden_at && top.author_id !== u.id && !mod)) throw new Oops('We could not find this topic.', 404);
    const post = (x: Row, first = false) => x.hidden_at && x.author_id !== u.id && !mod ? h`<article class="m a post off"><p>The office team hid this post.</p></article>` : h`<article class="m a post${x.hidden_at ? ' off' : ''}${x.author_id === u.id ? ' own' : ''}" id="p${x.id}"><p class="by"><b>${by(x)}</b><time>${when(x.created_at)}</time></p><div data-as-written>${prose(x.body)}</div>
${x.hidden_at ? h`<div class="note bad"><b>Hidden by the office team:</b> ${x.hidden_why}${x.author_id === u.id ? x.appeal_by ? h`<p>A second person looked at your appeal and agreed to keep it hidden${x.appeal_note ? `: ${x.appeal_note}` : ''}.</p>` : x.appealed_at ? h`<p>A different person is looking at your appeal.</p>` : h`<form class="form" method="post" action="/members/${id}/appeal"><input type="hidden" name="post" value="${x.id}"><label>Do you think this was wrong? Tell us why<textarea name="why" rows="2" required maxlength="600"></textarea></label><button class="btn line small">Appeal</button></form>` : ''}</div>`
      : x.author_id === u.id ? h`<form method="post" action="/members/${id}/delete"><input type="hidden" name="post" value="${x.id}"><button class="btn line small">Delete my ${first ? 'topic' : 'reply'}</button></form>` : x.flagged ? h`<p class="fine">You reported this. The office team will look at it.</p>` : h`<details><summary>Report this</summary><form class="form" method="post" action="/members/${id}/report"><input type="hidden" name="post" value="${x.id}"><label>What is wrong?<input name="why" required maxlength="300" placeholder="It shows a client’s name"></label><button class="btn line small">Send report</button></form></details>`}</article>`;
    return page(c, { title: top.title, area: 'account', error, status: error ? 400 : 200, body: h`<p><a href="/members">Back to members’ discussions</a></p><h1 data-as-written>${top.title}</h1><p>${subjects[top.subject]}</p>${top.asker ? h`<p class="note">This person asked AIPC for help. An expert is preparing the answer. Their name is hidden. Share what you know. Do not ask who they are, and do not sell anything.</p>` : ''}<section class="chat gl room" data-live="/members/${id}/status" data-status="${l.length}"><h2 class="vh">${plural(l.filter(x => x.parent_id && !x.hidden_at).length, 'reply', 'replies')}</h2><div class="log" tabindex="0" aria-label="Conversation">${post(top, true)}${l.filter(x => x.parent_id).map(x => post(x))}</div>
${top.closed_at ? h`<p class="note">This topic is closed for new replies.</p>` : top.hidden_at ? '' : h`<form class="say" method="post"><textarea name="body" rows="2" required maxlength="4000" aria-label="Your reply" placeholder="Write a message">${typed}</textarea><button class="btn">Send</button></form>`}</section>` });
  };
  app.get('/members/:id/status', async (c, _b, p) => { await inside(c); c.reply.header('Cache-Control', 'no-store'); return { status: String((await c.db.one(`SELECT count(*)::int n FROM talks WHERE NOT open AND (id=$1 OR parent_id=$1)`, [num(p.id)]))!.n) } });
  app.get('/members/:id', (c, _b, p) => topic(c, num(p.id)));
  app.post('/members/:id', async (c, b, p) => {
    const { u } = await inside(c), id = num(p.id), body = str(b, 'body', 4000);
    try { clean(body, 3) } catch (e) { if (e instanceof Oops) return topic(c, id, e.message, body); throw e }
    await c.db.tx(async t => {
      const top = await t.one(`SELECT t.title,t.author_id,t.asker,coalesce(w.email,q.email) email,q.ref,EXISTS(SELECT 1 FROM talks r WHERE r.parent_id=t.id AND NOT r.asker AND r.created_at>now()-interval '1 hour') told FROM talks t LEFT JOIN users w ON w.id=t.author_id LEFT JOIN questions q ON q.id=t.question_id WHERE t.id=$1 AND NOT t.open AND parent_id IS NULL AND hidden_at IS NULL AND t.closed_at IS NULL FOR UPDATE OF t`, [id]);
      if (!top) throw new Oops('This topic is closed for new replies.', 409);
      await t.q(`INSERT INTO talks(parent_id,author_id,body,asker) VALUES($1,$2,$3,$4)`, [id, u.id, body, top.asker && top.author_id === u.id]);
      // One email an hour at most, so a lively chat does not fill an inbox.
      if (top.author_id !== u.id && top.email && !top.told) await sendEmail(t, top.email, `A member replied to your topic`, `Topic: ${top.title}`, top.ref ? openLink(top.ref) : '/members/' + id, 'Read the reply');
    });
    return back(c, '/members/' + id, 'sent');
  });
  postActions(app, '/members', false, async c => (await inside(c)).u, topic);

  // ---------- Discussion desk ----------
  app.get('/office/talks', async c => {
    const u = need(c, 'moderate'), sel = `SELECT t.*,CASE WHEN t.asker THEN 'The person who asked' ELSE u.name END name,coalesce(t.parent_id,t.id) topic,coalesce(p.title,t.title) about,k.name hider,(SELECT json_agg(json_build_object('why',f.reason,'at',f.created_at) ORDER BY f.id) FROM flags f WHERE f.talk_id=t.id AND f.closed_at IS NULL) flags FROM talks t LEFT JOIN users u ON u.id=t.author_id LEFT JOIN talks p ON p.id=t.parent_id LEFT JOIN users k ON k.id=t.hidden_by WHERE `;
    const [told, asked, off] = await Promise.all([c.db.q(sel + `t.hidden_at IS NULL AND EXISTS(SELECT 1 FROM flags f WHERE f.talk_id=t.id AND f.closed_at IS NULL) ORDER BY t.id`), c.db.q(sel + `t.appealed_at IS NOT NULL AND t.appeal_by IS NULL ORDER BY t.appealed_at`), c.db.q(sel + `t.hidden_at IS NOT NULL AND (t.appealed_at IS NULL OR t.appeal_by IS NOT NULL) ORDER BY t.hidden_at DESC LIMIT 30`)]);
    const card = (x: Row, form: any) => h`<article class="card"><p class="by"><b>${x.name || 'A member'}</b> in <a href="${x.open ? '/community' : '/members'}/${x.topic}#p${x.id}">${x.about}</a> <span class="tag">${x.open ? 'Community' : 'Members only'}</span><time>${when(x.created_at)}</time></p>${prose(x.body)}${x.held ? h`<p class="note">Three people reported this, so it is out of sight until you decide.</p>` : ''}${(x.flags ?? []).map((f: any) => h`<p class="note bad"><b>Reported:</b> ${f.why}</p>`)}${x.hidden_at ? h`<p class="note"><b>${x.hider} hid it:</b> ${x.hidden_why}</p>` : ''}${form}</article>`;
    return page(c, { title: 'Discussion desk', area: 'team', body: h`<h1>Discussion desk</h1><p class="lead">Hide a post only when it breaks a rule: private details, abuse, false health or legal claims, or selling. Disagreeing is fine.</p>
<h2>Reported posts</h2>${told.length ? told.map(x => card(x, h`<form class="form" method="post" action="/office/talks/${x.id}"><label>Which rule does it break?<input name="why" maxlength="300" placeholder="Needed if you hide it. The author reads this."></label><div class="row"><button class="btn danger" name="do" value="hide">Hide the post</button><button class="btn line" name="do" value="keep">It can stay</button></div></form>`)) : h`<p>Nothing to check.</p>`}
<h2>Appeals</h2>${asked.length ? asked.map(x => card(x, h`<p><b>The author writes:</b> ${x.appeal}</p>${x.hidden_by === u.id ? h`<p class="fine">You hid this post, so a colleague decides the appeal.</p>` : h`<form class="form" method="post" action="/office/talks/${x.id}"><label>Note to the author<input name="why" maxlength="300"></label><div class="row"><button class="btn" name="do" value="restore">Show it again</button><button class="btn line" name="do" value="refuse">Keep it hidden</button></div></form>`}`)) : h`<p>No appeals.</p>`}
<h2>Hidden posts</h2>${off.length ? off.map(x => card(x, x.appeal_by ? h`<p class="fine">Appeal decided.</p>` : '')) : h`<p>None.</p>`}` });
  });
  app.post('/office/talks/:id', async (c, b, p) => {
    const u = need(c, 'moderate'), id = num(p.id), why = str(b, 'why', 300), what = String(b.do);
    if (what === 'hide' && why.length < 5) throw new Oops('Write which rule the post breaks. The author reads it.');
    await c.db.tx(async t => {
      const x = await t.one(`SELECT t.*,coalesce(u.email,CASE WHEN t.asker THEN q.email END,'') email,q.ref FROM talks t LEFT JOIN users u ON u.id=t.author_id LEFT JOIN talks o ON o.id=coalesce(t.parent_id,t.id) LEFT JOIN questions q ON q.id=o.question_id WHERE t.id=$1 FOR UPDATE OF t`, [id]);
      if (!x) throw new Oops('This post is gone.', 404);
      if (x.author_id === u.id) throw new Oops('A colleague must decide about your own post.', 403);
      const link = x.asker && x.ref ? openLink(x.ref) : (x.open ? '/community/' : '/members/') + (x.parent_id ?? x.id);
      if (what === 'hide' && !x.hidden_at) { await t.q(`UPDATE talks SET hidden_by=$2,hidden_at=now(),hidden_why=$3,held=false WHERE id=$1`, [id, u.id, why]); if (x.email) await sendEmail(t, x.email, 'We hid one of your posts', `Reason: ${why}${x.author_id ? '\n\nYou can appeal once. A different person will look at it.' : ''}`, link, 'See the post') }
      else if (what === 'keep' && !x.hidden_at) await t.q(`UPDATE talks SET held=false WHERE id=$1`, [id]);
      else if (['restore', 'refuse'].includes(what) && x.appealed_at && !x.appeal_by) {
        if (x.hidden_by === u.id) throw new Oops('You hid this post, so a colleague decides the appeal.', 403);
        if (what === 'restore') await t.q(`UPDATE talks SET hidden_by=NULL,hidden_at=NULL,hidden_why='',appeal_by=$2,appeal_note=$3 WHERE id=$1`, [id, u.id, why]); else await t.q(`UPDATE talks SET appeal_by=$2,appeal_note=$3 WHERE id=$1`, [id, u.id, why]);
        if (x.email) await sendEmail(t, x.email, what === 'restore' ? 'Your post is back' : 'Your post stays hidden', `A different person looked at your appeal.${why ? `\n\n${why}` : ''}`, link, 'See the post');
      } else throw new Oops('Someone has already decided this.', 409);
      await t.q(`UPDATE flags SET closed_by=$2,closed_at=now() WHERE talk_id=$1 AND closed_at IS NULL`, [id, u.id]);
      await audit(t, u.id, ({ hide: 'hid post', keep: 'kept post', restore: 'restored post', refuse: 'refused appeal' } as any)[what], 'post ' + id, why);
    });
    return back(c, '/office/talks', 'done');
  });

  app.get('/account/contributions', async c => {
    const u = need(c), [a, talks, guides, parts, offers, may2] = await Promise.all([
      c.db.q(`SELECT q.ref,q.subject,q.status,x.updated_at FROM answers x JOIN questions q ON q.id=x.question_id WHERE x.author_id=$1 AND x.status='approved' ORDER BY x.updated_at DESC`, [u.id]),
      c.db.q(`SELECT coalesce(t.parent_id,t.id) id,coalesce(p.title,t.title) title,t.parent_id IS NULL first,t.open,t.created_at FROM talks t LEFT JOIN talks p ON p.id=t.parent_id WHERE t.author_id=$1 AND NOT t.asker AND t.hidden_at IS NULL ORDER BY t.id DESC`, [u.id]),
      c.db.q(`SELECT DISTINCT g.slug,g.title FROM guides g JOIN answers x ON x.question_id=g.from_question AND x.status='approved' WHERE x.author_id=$1 AND g.published`, [u.id]),
      c.db.q(`SELECT q.ref,q.subject,p.updated_at FROM parts p JOIN questions q ON q.id=p.question_id WHERE p.user_id=$1 AND p.body<>'' AND p.status<>'declined' ORDER BY p.updated_at DESC`, [u.id]), c.db.q(`SELECT * FROM offers WHERE user_id=$1 ORDER BY id DESC LIMIT 30`, [u.id]), canOffer(c.db, u)]);
    const solved = a.filter(x => x.status === 'solved').length;
    return page(c, { title: 'My contributions', area: 'account', body: h`<h1>My contributions</h1><p class="lead">What you gave to other people. Only you can see this page.</p><div class="nums"><div><b>${a.length}</b>answers sent</div><div><b>${solved}</b>solved the problem</div><div><b>${guides.length}</b>became guides</div><div><b>${talks.length}</b>posts in discussions</div></div>
${may2 ? h`<h2>Give something</h2><div class="grid three">${Object.entries(kinds).map(([k, [t, d]]) => h`<a class="card link" href="/account/offer/${k}"><h3>${t}</h3><p>${d}</p></a>`)}</div>` : ''}${has(u, 'expert') ? h`<form method="post" action="/team/available" class="inline"><input type="hidden" name="from" value="me"><p>${u.available ? 'You are taking new questions.' : 'You are away. Heads cannot send you new questions.'}</p><button class="btn line" name="to" value="${u.available ? 'no' : 'yes'}">${u.available ? 'I am away' : 'I am back'}</button></form>` : ''}
${offers.length ? h`<h2>What I offered</h2><ul class="lines">${offers.map(o => h`<li><span><b data-as-written>${o.title}</b> <span class="tag">${offerStatus[o.status]}</span>${o.note ? h`<br><span data-as-written>${o.note}</span>` : ''}</span>${o.status === 'sent' || (o.kind === 'time' && o.status === 'accepted') ? h`<form method="post" action="/account/offers/${o.id}/back"><button class="btn line small">Take it back</button></form>` : h`<time>${day(o.created_at)}</time>`}</li>`)}</ul>` : ''}
${parts.length ? h`<h2>Parts I added for other experts</h2><ul class="lines">${parts.map(x => h`<li><span>${x.ref}, ${subjects[x.subject]}</span><time>${day(x.updated_at)}</time></li>`)}</ul>` : ''}
${a.length ? h`<h2>Answers</h2><ul class="lines">${a.slice(0, 30).map(x => h`<li><span>${x.ref}, ${subjects[x.subject]}</span><time>${day(x.updated_at)}</time></li>`)}</ul>` : ''}${guides.length ? h`<h2>Guides from my answers</h2><ul class="lines">${guides.map(g => h`<li><a href="/help/${g.slug}">${g.title}</a></li>`)}</ul>` : ''}
${talks.length ? h`<h2>Posts</h2><ul class="lines">${talks.slice(0, 30).map(x => h`<li><span><a href="${x.open ? '/community' : '/members'}/${x.id}">${x.title}</a>${x.first ? '' : ' (reply)'}</span><time>${day(x.created_at)}</time></li>`)}</ul>` : ''}${a.length || talks.length || offers.length || parts.length || may2 ? '' : h`<div class="empty"><h2>Nothing yet</h2><p>Verified members can share what they know in the discussions. Approved experts also answer questions.</p><a class="btn" href="/join">See how to join</a></div>`}` });
  });
}
