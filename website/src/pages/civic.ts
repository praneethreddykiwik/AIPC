import { h, prose, sources, day, when, eventWhen, plural } from '../html.ts';
import { page, hero, back, str, need, num, type App, type C } from '../web.ts';
import { Oops } from '../questions.ts';
import { sendEmail } from '../email.ts';
import { audit } from './office.ts';
import { dateIn, until } from './roles.ts';
import { canOffer } from './offers.ts';
import { clean, writers } from './members.ts';
import type { Db, Q, Row } from '../db.ts';
import { sendPhoto } from '../media.ts';
import { eventPhoto } from '../sections.ts';
import { has } from '../auth.ts';

/** Event sign-ups and policy topics. */
const csv = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` };
const mapUrl = /^https:\/\/[^\s<>"']+$/;

/** Gives free places to the people who have waited longest. Call it with the event row locked. */
async function fill(t: Q, e: Row) {
  const going = (await t.one(`SELECT count(*)::int n FROM signups WHERE post_id=$1 AND status='going'`, [e.id]))!.n, free = e.places ? e.places - going : 1000;
  if (free <= 0) return;
  for (const s of await t.q(`UPDATE signups s SET status='going' FROM users u WHERE u.id=s.user_id AND s.id IN(SELECT id FROM signups WHERE post_id=$1 AND status='waiting' ORDER BY id LIMIT $2) RETURNING u.email`, [e.id, free])) if (s.email) await sendEmail(t, s.email, `You have a place: ${e.title}`, `A place has opened, and it is yours.\n\n${when(e.starts_at)}, ${e.place}\n\nCannot come? Please give your place back, so someone else can.`, '/events/' + e.id, 'See the event');
}
/** After the office team saves an event: tells people about a new time or place, or that it is off, and fills new places. */
export async function eventSaved(db: Db, id: number, was: Row | null, signup: boolean, places: number) {
  await db.tx(async t => {
    const e = await t.one(`UPDATE posts SET signup=$2,places=$3 WHERE id=$1 AND kind='event' RETURNING *`, [id, signup, places]); if (!e) return;
    const future = new Date(e.starts_at) > new Date(), moved = was && (+new Date(was.starts_at) !== +new Date(e.starts_at) || was.place !== e.place), off = was?.published && !e.published;
    if (was && (future || new Date(was.starts_at) > new Date()) && (off || (moved && e.published))) for (const s of await t.q(`SELECT u.email FROM signups s JOIN users u ON u.id=s.user_id WHERE s.post_id=$1 AND s.status<>'cancelled' AND u.email IS NOT NULL`, [id])) await sendEmail(t, s.email, off ? `This event will not happen for now: ${e.title}` : `New time or place: ${e.title}`, off ? 'We are sorry. We will email you if we set a new date.' : `${when(e.starts_at)}, ${e.place}`, off ? '/updates' : '/events/' + id, off ? 'See other events' : 'See the event');
    if (e.published && future && signup) await fill(t, e);
  });
}
/** Runs every minute. One reminder for each person, the day before. */
export async function remindEvents(db: Db) {
  await db.tx(async t => {
    for (const s of await t.q(`UPDATE signups s SET told_at=now() FROM posts p,users u WHERE p.id=s.post_id AND u.id=s.user_id AND s.status='going' AND s.told_at IS NULL AND p.published AND p.starts_at BETWEEN now() AND now()+interval '24 hours' AND s.created_at<now()-interval '1 hour' RETURNING u.email,p.id,p.title,p.place,p.starts_at`)) if (s.email) await sendEmail(t, s.email, `Coming up soon: ${s.title}`, `${when(s.starts_at)}, ${s.place}\n\nCannot come? Please give your place back.`, '/events/' + s.id, 'See the event');
    for (const p of await t.q(`UPDATE providers SET told_at=now() WHERE status='live' AND told_at IS NULL AND review_due<now()+interval '14 days' RETURNING name`)) for (const w of await writers(t)) await sendEmail(t, w.email, `Check this outside help again: ${p.name}`, 'It leaves the public list by itself when its check runs out.', '/office/providers', 'Open the list');
  });
}
const isOpen = (x: Row) => x.status === 'open' && new Date(x.closes_at) > new Date();

const istDay = (d: Date | string) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export function civicPages(app: App) {
  // ---------- Events ----------
  const event = async (c: C, id: number, error = '') => {
    const e = await c.db.one(`SELECT p.*,c.name chapter,(SELECT count(*)::int FROM signups s WHERE s.post_id=p.id AND s.status='going') going FROM posts p LEFT JOIN chapters c ON c.id=p.chapter_id WHERE p.id=$1 AND p.kind='event' AND p.published`, [id]); if (!e) throw new Oops('We could not find this event.', 404);
    const me = c.user ? await c.db.one(`SELECT * FROM signups WHERE post_id=$1 AND user_id=$2 AND status<>'cancelled'`, [id, c.user.id]) : null, past = e.signup ? new Date(e.starts_at) < new Date() : istDay(e.starts_at) < istDay(new Date()), full = e.places > 0 && e.going >= e.places;
    return page(c, { title: e.title, error, status: error ? 400 : 200, body: h`${hero(e.title, `${eventWhen(e.starts_at)}, ${e.place}`)}<div class="wrap read"><article class="prose">${eventPhoto(e) ? h`<img class="evpic" src="${eventPhoto(e)}" alt="">` : ''}${prose(e.body, true)}${e.chapter ? h`<p class="fine">By the ${e.chapter} team.</p>` : ''}</article><aside><div class="card">${past ? h`<h2>This event is over</h2><p><a href="/updates">See what is coming up</a></p>` : !e.signup ? h`<h2>How to take part</h2><p>You do not sign up on this website. The details are on this page.</p>`
      : me ? h`<h2>${me.status === 'going' ? 'You have a place' : 'You are on the waiting list'}</h2><p>${me.status === 'going' ? 'We remind you by email before it starts.' : 'We will email you if a place opens.'}</p><form method="post" action="/events/${id}/leave"><button class="btn line">I cannot come</button></form>`
      : h`<h2>${full ? 'All places are taken' : 'Keep a place'}</h2>${e.places ? h`<p>${full ? 'Join the waiting list. We will email you if a place opens.' : `${e.places - e.going} of ${e.places} places are free.`}</p>` : ''}${c.user ? h`<form class="form" method="post" action="/events/${id}/join"><label>Do you need anything to take part? (optional)<input name="needs" maxlength="200" placeholder="Wheelchair access, sign language"></label><button class="btn">${full ? 'Join the waiting list' : 'I am coming'}</button></form>` : h`<p>It is free. We need your email to tell you about changes.</p><a class="btn" href="/signin?next=/events/${id}">Sign in to sign up</a>`}`}</div><p class="fine">Everyone is welcome. You do not have to be a member or support a party.</p></aside></div>` });
  };
  app.get('/events/:id/photo', async (c, _b, p) => { const e = await c.db.kept.one(`SELECT photo,published FROM posts WHERE id=$1 AND kind='event'`, [num(p.id)]); return sendPhoto(c.req, c.reply, c.db, e && (e.published || has(c.user, 'office')) ? e.photo : '') });
  app.get('/events/:id', (c, _b, p) => event(c, num(p.id)));
  app.post('/events/:id/join', async (c, b, p) => {
    const u = need(c), id = num(p.id);
    try {
      await c.db.tx(async t => {
        const e = await t.one(`SELECT * FROM posts WHERE id=$1 AND kind='event' AND published AND signup AND starts_at>now() FOR UPDATE`, [id]); if (!e) throw new Oops('You cannot sign up for this event.', 409);
        const old = await t.one(`SELECT status FROM signups WHERE post_id=$1 AND user_id=$2`, [id, u.id]); if (old && old.status !== 'cancelled') return;
        const n = (await t.one(`SELECT count(*) FILTER(WHERE status='going')::int going,count(*) FILTER(WHERE status='waiting')::int waiting FROM signups WHERE post_id=$1`, [id]))!, status = e.places && (n.going >= e.places || n.waiting) ? 'waiting' : 'going';
        // A new row keeps the waiting list in order when someone comes back.
        await t.q(`DELETE FROM signups WHERE post_id=$1 AND user_id=$2`, [id, u.id]); await t.q(`INSERT INTO signups(post_id,user_id,status,needs) VALUES($1,$2,$3,$4)`, [id, u.id, status, str(b, 'needs')]);
        await sendEmail(t, u.email, status === 'going' ? `You have a place: ${e.title}` : `You are on the waiting list: ${e.title}`, `${when(e.starts_at)}, ${e.place}\n\n${status === 'going' ? 'Cannot come? Please give your place back, so someone else can.' : 'We will email you if a place opens.'}`, '/events/' + id, 'See the event');
      });
    } catch (e) { if (e instanceof Oops && e.code === 409) return event(c, id, e.message); throw e }
    return back(c, '/events/' + id, 'done');
  });
  app.post('/events/:id/leave', async (c, _b, p) => {
    const u = need(c), id = num(p.id);
    await c.db.tx(async t => { const e = await t.one(`SELECT * FROM posts WHERE id=$1 AND kind='event' AND starts_at>now() FOR UPDATE`, [id]); if (!e) throw new Oops('This event has started.', 409); if (await t.one(`UPDATE signups SET status='cancelled',needs='' WHERE post_id=$1 AND user_id=$2 AND status<>'cancelled' RETURNING id`, [id, u.id])) await fill(t, e) });
    return back(c, '/events/' + id, 'done');
  });
  app.get('/account/events', async c => {
    const u = need(c), l = await c.db.q(`SELECT p.id,p.title,p.place,p.starts_at,p.starts_at>now() soon,s.status FROM signups s JOIN posts p ON p.id=s.post_id WHERE s.user_id=$1 AND s.status<>'cancelled' AND p.published ORDER BY p.starts_at DESC LIMIT 50`, [u.id]), row = (x: Row) => h`<a class="card link qrow" href="/events/${x.id}"><div><h3>${x.title}</h3><p>${when(x.starts_at)}, ${x.place}</p></div><span class="tag ${x.status === 'going' ? 'solved' : 'waiting'}">${x.status === 'going' ? 'You have a place' : 'Waiting list'}</span></a>`, soon = l.filter(x => x.soon).reverse(), past = l.filter(x => !x.soon);
    return page(c, { title: 'My events', area: 'account', body: h`<h1>My events</h1>${soon.length ? h`<h2>Coming up</h2>${soon.map(row)}` : h`<div class="empty"><h2>Nothing planned</h2><p>Our events are open to everyone.</p><a class="btn" href="/updates">See events</a></div>`}${past.length ? h`<h2>Past events</h2>${past.map(row)}` : ''}` });
  });
  app.get('/office/events', async c => {
    need(c, 'events'); const l = await c.db.q(`SELECT p.*,count(s.id) FILTER(WHERE s.status='going')::int going,count(s.id) FILTER(WHERE s.status='waiting')::int waiting,count(s.id) FILTER(WHERE s.came)::int came FROM posts p LEFT JOIN signups s ON s.post_id=p.id WHERE p.kind='event' GROUP BY p.id ORDER BY p.starts_at DESC LIMIT 100`);
    return page(c, { title: 'Event sign-ups', area: 'team', body: h`<h1>Event sign-ups</h1><p class="lead">Turn on sign-up and set the number of places when you edit an event.</p><p><a class="btn" href="/office/post/new?kind=event">Add an event</a></p>${l.length ? l.map(e => h`<a class="card link qrow" href="/office/events/${e.id}"><div><h3>${e.title}</h3><p>${when(e.starts_at)}. ${e.signup ? `${e.going} coming${e.places ? ` of ${e.places}` : ''}, ${e.waiting} waiting${new Date(e.starts_at) < new Date() ? `, ${e.came} came` : ''}` : 'No sign-up needed'}.</p></div><span class="tag ${e.published ? 'solved' : 'new'}">${e.published ? 'Published' : 'Draft'}</span></a>`) : h`<div class="empty"><h2>No events yet</h2></div>`}` });
  });
  const roll = async (c: C, id: number) => { need(c, 'events'); const e = await c.db.one(`SELECT * FROM posts WHERE id=$1 AND kind='event'`, [id]); if (!e) throw new Oops('We could not find this event.', 404); return { e, l: await c.db.q(`SELECT s.*,u.name,u.email FROM signups s JOIN users u ON u.id=s.user_id WHERE s.post_id=$1 AND s.status<>'cancelled' ORDER BY s.status,s.id`, [id]) } };
  app.get('/office/events/:id', async (c, _b, p) => {
    const { e, l } = await roll(c, num(p.id)), started = +new Date(e.starts_at) < Date.now() + 2 * 36e5;
    return page(c, { title: e.title, area: 'team', body: h`<p><a href="/office/events">Back to events</a></p><h1>${e.title}</h1><p class="lead">${when(e.starts_at)}, ${e.place}</p><p><a class="btn line" href="/office/post/${e.id}">Edit the event</a>${l.length ? h` <a class="btn line" href="/office/events/${e.id}/list.csv">Download the list</a>` : ''}</p>${l.length ? h`<div class="scroll"><table><thead><tr><th>Name</th><th>Place</th><th>Needs</th><th>Came</th></tr></thead><tbody>${l.map(s => h`<tr><td>${s.name || s.email}</td><td>${s.status === 'going' ? 'Coming' : 'Waiting list'}</td><td>${s.needs || 'Nothing'}</td><td>${s.status !== 'going' ? '' : started ? h`<form class="inline" method="post" action="/office/events/${e.id}/came"><input type="hidden" name="who" value="${s.id}"><button class="btn line small" name="came" value="${s.came ? 'no' : 'yes'}" aria-label="${s.came ? 'Undo' : 'Mark as came'}: ${s.name || s.email}">${s.came ? 'Came. Undo' : 'Mark as came'}</button></form>` : 'Not yet'}</td></tr>`)}</tbody></table></div><p class="fine">Use this list only for this event. Never for a political campaign.</p>` : h`<div class="empty"><h2>Nobody has signed up yet</h2></div>`}` });
  });
  app.post('/office/events/:id/came', async (c, b, p) => { need(c, 'events'); const x = await c.db.one(`UPDATE signups s SET came=$3 FROM posts p WHERE p.id=s.post_id AND s.id=$1 AND s.post_id=$2 AND s.status='going' AND p.starts_at<now()+interval '2 hours' RETURNING s.id`, [num(b.who), num(p.id), b.came === 'yes']); if (!x) throw new Oops('You can mark this when the event starts.', 409); return back(c, '/office/events/' + num(p.id), 'saved') });
  app.get('/office/events/:id/list.csv', async (c, _b, p) => { const { e, l } = await roll(c, num(p.id)); await audit(c.db, c.user!.id, 'downloaded event list', e.title); c.reply.type('text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename="event-${e.id}.csv"`).header('Cache-Control', 'no-store'); return c.reply.send('Name,Email,Status,Needs,Came\r\n' + l.map(s => [s.name, s.email, s.status, s.needs, s.came ? 'yes' : ''].map(csv).join(',')).join('\r\n') + '\r\n') });

  // ---------- Policy topics ----------
  app.get('/policy', async c => {
    const l = await c.db.kept.q(`SELECT p.*,(SELECT count(*)::int FROM evidence e WHERE e.policy_id=p.id AND e.status='shown') n FROM policies p WHERE status<>'draft' ORDER BY id DESC LIMIT 100`), card = (x: Row) => h`<a class="card link" href="/policy/${x.id}"><small>${isOpen(x) ? `Open until ${day(x.closes_at)}` : x.outcome ? 'See what happened next' : 'Closed'}</small><h3>${x.title}</h3><p>${x.question}</p><p><b>${plural(x.n, 'piece of evidence', 'pieces of evidence')}</b></p></a>`, now = l.filter(isOpen), old = l.filter(x => !isOpen(x));
    return page(c, { title: 'Policy topics', body: h`${hero('Your experience can inform policy', 'Professionals contribute evidence on new laws and rules, and we publish it for everyone to read.')}<div class="wrap sect"><h2>Open now</h2>${now.length ? h`<div class="grid three">${now.map(card)}</div>` : h`<p>No open topic now.</p>`}${old.length ? h`<h2>Closed topics</h2><div class="grid three">${old.map(card)}</div>` : ''}<h2>How it works</h2><ol class="steps"><li><h3>We ask one clear question</h3><p>It comes with background and official sources.</p></li><li><h3>Members and experts send evidence</h3><p>Each person says if they have an interest in the result.</p></li><li><h3>An expert writes a summary</h3><p>A second person checks that it is fair to every side.</p></li><li><h3>We report what happened next</h3><p>Only with a document you can open. We never claim a change we cannot show.</p></li></ol></div>` });
  });
  const topic = async (c: C, id: number, error = '', v: Record<string, string> = {}) => {
    const [x, l] = await Promise.all([c.db.one(`SELECT * FROM policies WHERE id=$1 AND status<>'draft'`, [id]), c.db.q(`SELECT e.*,CASE WHEN u.show_name AND u.name<>'' THEN u.name ELSE 'A professional' END who,u.profession FROM evidence e JOIN users u ON u.id=e.user_id WHERE e.policy_id=$1 AND e.status='shown' ORDER BY e.id`, [id])]); if (!x) throw new Oops('We could not find this topic.', 404);
    const u = c.user, me = u ? await c.db.one(`SELECT * FROM evidence WHERE policy_id=$1 AND user_id=$2`, [id, u.id]) : null, can = u && !me && isOpen(x) ? await canOffer(c.db, u) : false;
    return page(c, { title: x.title, error, status: error ? 400 : 200, body: h`${hero(x.title, x.question)}<div class="wrap read"><div><article class="prose"><p class="fine">${isOpen(x) ? `Open until ${day(x.closes_at)}` : 'Closed for new evidence'}</p><h2>Background</h2>${prose(x.background)}${x.sources ? sources(x.sources) : ''}${x.summary && x.summary_ok ? h`<h2>Expert summary</h2>${prose(x.summary)}<p class="fine">A second person checked this summary.</p>` : ''}${x.outcome ? h`<h2>What happened next</h2>${prose(x.outcome)}<p><a href="${x.outcome_link}" target="_blank" rel="noopener noreferrer">Open the document</a></p>` : ''}</article>
<h2>Evidence</h2>${l.length ? l.map(e => h`<article class="card post"><p class="by"><b>${[e.who, e.profession].filter(Boolean).join(', ')}</b><time>${day(e.created_at)}</time></p><div data-as-written>${prose(e.body)}</div>${e.sources ? sources(e.sources) : ''}<p class="fine"><b>Interest in the result:</b> <span data-as-written>${e.interest}</span></p></article>`) : h`<p>Nothing published yet.</p>`}
${can ? h`<form class="card form" method="post"><h2>Send evidence</h2><label>Your experience can inform policy<textarea name="body" rows="7" required minlength="60" maxlength="4000">${v.body}</textarea></label><label>Sources, one on each line (optional)<textarea name="sources" rows="2" maxlength="1500">${v.sources}</textarea></label><label>Could you, your employer or your client gain or lose from this?<input name="interest" required maxlength="300" value="${v.interest}" placeholder="No, or tell us how"></label><p class="fine">Everyone can read this after the office team checks it. Facts, not slogans. Leave out names and private details.</p><button class="btn">Send</button></form>` : ''}</div>
<aside><div class="card">${me ? h`<h2>Your evidence</h2><p><span class="tag">${({ sent: 'Being read', shown: 'Published', refused: 'Not published' } as any)[me.status]}</span></p>${me.note ? h`<p data-as-written>${me.note}</p>` : ''}${isOpen(x) ? h`<form method="post" action="/policy/${id}/back"><button class="btn line small">Take it back</button></form>` : ''}` : !isOpen(x) ? h`<h2>This topic is closed</h2><p><a href="/policy">See open topics</a></p>` : can ? h`<h2>You can take part</h2><p>One piece of evidence for each person.</p>` : h`<h2>Who can send evidence</h2><p>Verified members and approved experts. Everyone can read it.</p><a class="btn line" href="${u ? '/join' : `/signin?next=/policy/${id}`}">${u ? 'See how to join' : 'Sign in'}</a>`}</div><p class="fine">This is not an official government consultation.</p></aside></div>` });
  };
  app.get('/policy/:id', (c, _b, p) => topic(c, num(p.id)));
  app.post('/policy/:id', async (c, b, p) => {
    const u = need(c), id = num(p.id), v = { body: str(b, 'body', 4000), sources: str(b, 'sources', 1500), interest: str(b, 'interest', 300) };
    if (!await canOffer(c.db, u)) throw new Oops('Verified members and approved experts can send evidence. Everyone can read it.', 403);
    try {
      clean(v.body, 60); clean(v.interest, 2);
      await c.db.tx(async t => {
        const x = await t.one(`SELECT * FROM policies WHERE id=$1 FOR SHARE`, [id]); if (!x || !isOpen(x)) throw new Oops('This topic is closed for new evidence.');
        if (!await t.one(`INSERT INTO evidence(policy_id,user_id,body,sources,interest) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id`, [id, u.id, v.body, v.sources, v.interest])) throw new Oops('You already sent evidence for this topic.');
        for (const w of await writers(t)) if (w.email !== u.email) await sendEmail(t, w.email, 'New evidence to read', `Topic: ${x.title}`, '/office/policy/' + id, 'Read it');
      });
    } catch (e) { if (e instanceof Oops) return topic(c, id, e.message, v); throw e }
    return back(c, '/policy/' + id, 'sent');
  });
  app.post('/policy/:id/back', async (c, _b, p) => { const u = need(c); if (!await c.db.one(`DELETE FROM evidence e USING policies p WHERE p.id=e.policy_id AND e.policy_id=$1 AND e.user_id=$2 AND p.status='open' AND p.closes_at>now() RETURNING e.id`, [num(p.id), u.id])) throw new Oops('This topic is closed, so the evidence stays.', 409); return back(c, '/policy/' + num(p.id), 'removed') });

  app.get('/office/policy', async c => {
    need(c, 'policy'); const l = await c.db.q(`SELECT p.*,(SELECT count(*)::int FROM evidence e WHERE e.policy_id=p.id AND e.status='sent') fresh FROM policies p ORDER BY id DESC`);
    return page(c, { title: 'Policy topics', area: 'team', body: h`<h1>Policy topics</h1><p class="lead">Ask one fair question. Do not say which answer AIPC wants.</p><p><a class="btn" href="/office/policy/new">Add a topic</a></p>${l.map(x => h`<a class="card link qrow" href="/office/policy/${x.id}"><div><h3>${x.title}</h3><p>${x.fresh ? `${x.fresh} to read. ` : ''}Closes ${day(x.closes_at)}.</p></div><span class="tag ${isOpen(x) ? 'solved' : x.status === 'draft' ? 'new' : 'waiting'}">${isOpen(x) ? 'Open' : x.status === 'draft' ? 'Draft' : 'Closed'}</span></a>`)}` });
  });
  const desk = async (c: C, x: Row, error = '') => {
    const u = need(c, 'policy'), l = x.id ? await c.db.q(`SELECT e.*,u.name,u.profession FROM evidence e JOIN users u ON u.id=e.user_id WHERE policy_id=$1 ORDER BY e.status<>'sent',e.id`, [x.id]) : [];
    return page(c, { title: x.id ? 'Edit topic' : 'New topic', area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/office/policy">Back to policy topics</a></p><h1>${x.id ? x.title : 'New topic'}</h1>
${l.length ? h`<h2>Evidence</h2>${l.map(e => h`<article class="card"><p class="by"><b>${[e.name || 'A professional', e.profession].filter(Boolean).join(', ')}</b><time>${when(e.created_at)}</time></p>${prose(e.body)}${e.sources ? sources(e.sources) : ''}<p><b>Interest in the result:</b> ${e.interest}</p>${e.user_id === u.id ? h`<p class="fine">This is yours, so a colleague decides.</p>` : h`<form class="form" method="post" action="/office/evidence/${e.id}"><label>Note to the person<input name="note" maxlength="300" placeholder="Needed if you do not publish it"></label><div class="row">${e.status === 'shown' ? '' : h`<button class="btn" name="do" value="show">Publish</button>`}${e.status === 'refused' ? '' : h`<button class="btn line" name="do" value="refuse">${e.status === 'shown' ? 'Take it down' : 'Do not publish'}</button>`}</div></form>`}</article>`)}` : ''}
<form class="card form" method="post"><h2>The topic</h2><label>Title<input name="title" required maxlength="140" value="${x.title}"></label><label>The question<input name="question" required maxlength="240" value="${x.question}"></label><label>Background, fair to every side<textarea name="background" rows="8" required maxlength="8000">${x.background}</textarea></label><label>Official sources, one on each line<textarea name="sources" rows="3" required maxlength="2000">${x.sources}</textarea></label><label>Closes on<input type="date" name="closes" required value="${dateIn(x.closes_at, 1)}"></label><div class="row"><button class="btn" name="do" value="open">Save and open</button><button class="btn line" name="do" value="draft">Save as a draft</button>${x.status === 'open' ? h`<button class="btn line" name="do" value="closed">Close it now</button>` : ''}</div></form>
${x.id && x.status !== 'draft' ? h`<form class="card form" method="post" action="/office/policy/${x.id}/summary"><h2>Expert summary</h2><p>${x.summary ? x.summary_ok ? 'Published.' : 'Waiting for a second person.' : 'Say what the evidence shows, and where people disagree.'}</p>${x.summary && !x.summary_ok && x.summary_by !== u.id ? h`<div class="note">${prose(x.summary)}</div><button class="btn" name="do" value="approve" formnovalidate>It is fair. Publish it</button>` : ''}<label>Text<textarea name="summary" rows="7" maxlength="8000">${x.summary}</textarea></label><button class="btn line" name="do" value="save">Save for a second person</button></form><form class="card form" method="post" action="/office/policy/${x.id}/outcome"><h2>What happened next</h2><p>Write only what the document shows.</p><label>Text<textarea name="outcome" rows="3" required maxlength="2000">${x.outcome}</textarea></label><label>Link to the document<input type="url" name="link" required maxlength="400" value="${x.outcome_link}" placeholder="https://"></label><button class="btn line">Publish</button></form>` : ''}` });
  };
  const get = async (c: C, id: number) => { need(c, 'policy'); const x = await c.db.one(`SELECT * FROM policies WHERE id=$1`, [id]); if (!x) throw new Oops('We could not find this topic.', 404); return x };
  app.get('/office/policy/new', c => desk(c, {}));
  app.get('/office/policy/:id', async (c, _b, p) => desk(c, await get(c, num(p.id))));
  app.post('/office/policy/:id', async (c, b, p) => {
    const u = need(c, 'policy'), old = p.id === 'new' ? null : await get(c, num(p.id)), v = { title: str(b, 'title', 140), question: str(b, 'question', 240), background: str(b, 'background', 8000), sources: str(b, 'sources', 2000) }, status = ['open', 'closed'].includes(b.do) ? b.do as string : 'draft', ends = until(str(b, 'closes', 10), 1) ?? (status === 'closed' && old ? new Date(old.closes_at).toISOString() : null);
    if (!v.title || !v.question || v.background.length < 40 || !/https?:\/\//.test(v.sources) || !ends) return desk(c, { ...old, ...v }, 'Please fill in every part, with one official link and a closing date in the next year.');
    if (old && old.status !== 'draft' && status === 'draft' && await c.db.one(`SELECT 1 FROM evidence WHERE policy_id=$1`, [old.id])) return desk(c, old, 'People have already sent evidence. Close the topic instead.');
    const a = [v.title, v.question, v.background, v.sources, ends, status], id = old ? (await c.db.q(`UPDATE policies SET title=$1,question=$2,background=$3,sources=$4,closes_at=$5,status=$6 WHERE id=$7`, [...a, old.id]), old.id) : (await c.db.one(`INSERT INTO policies(title,question,background,sources,closes_at,status) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`, a))!.id;
    await audit(c.db, u.id, `policy topic ${status}`, v.title); return back(c, '/office/policy/' + id, 'saved');
  });
  app.post('/office/policy/:id/summary', async (c, b, p) => {
    const u = need(c, 'policy'), x = await get(c, num(p.id));
    if (b.do === 'approve') { if (!await c.db.one(`UPDATE policies SET summary_ok=$2 WHERE id=$1 AND summary<>'' AND summary_ok IS NULL AND summary_by<>$2 RETURNING id`, [x.id, u.id])) throw new Oops('A different person must approve the summary.', 403) }
    else { const s = str(b, 'summary', 8000); if (s.length < 40) return desk(c, x, 'Write a longer summary.'); await c.db.q(`UPDATE policies SET summary=$2,summary_by=$3,summary_ok=NULL WHERE id=$1`, [x.id, s, u.id]) }
    await audit(c.db, u.id, b.do === 'approve' ? 'approved summary' : 'saved summary', x.title); return back(c, '/office/policy/' + x.id, b.do === 'approve' ? 'published' : 'waiting');
  });
  app.post('/office/policy/:id/outcome', async (c, b, p) => { const u = need(c, 'policy'), x = await get(c, num(p.id)), text = str(b, 'outcome', 2000), link = str(b, 'link', 400); if (text.length < 10 || !mapUrl.test(link)) return desk(c, x, 'Write what happened, and add a link that starts with https://'); await c.db.q(`UPDATE policies SET outcome=$2,outcome_link=$3 WHERE id=$1`, [x.id, text, link]); await audit(c.db, u.id, 'published outcome', x.title, link); return back(c, '/office/policy/' + x.id, 'published') });
  app.post('/office/evidence/:id', async (c, b, p) => {
    const u = need(c, 'policy'), ok = b.do === 'show', note = str(b, 'note', 300); if (!ok && note.length < 5) throw new Oops('Tell the person why.');
    const id = await c.db.tx(async t => { const e = await t.one(`SELECT e.*,u.email FROM evidence e JOIN users u ON u.id=e.user_id WHERE e.id=$1 FOR UPDATE OF e`, [num(p.id)]); if (!e) throw new Oops('This was taken back.', 404); if (e.user_id === u.id) throw new Oops('A colleague must decide about your own evidence.', 403); await t.q(`UPDATE evidence SET status=$2,note=$3,by_id=$4 WHERE id=$1`, [e.id, ok ? 'shown' : 'refused', note, u.id]); if (e.email) await sendEmail(t, e.email, ok ? 'Your evidence is published' : 'We did not publish your evidence', note || 'Thank you for taking part.', '/policy/' + e.policy_id, 'See the topic'); await audit(t, u.id, ok ? 'published evidence' : 'refused evidence', 'evidence ' + e.id, note); return e.policy_id });
    return back(c, '/office/policy/' + id, 'done');
  });
}
