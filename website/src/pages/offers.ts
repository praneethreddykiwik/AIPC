import { h, raw, prose, sources, day, when, slugify } from '../html.ts';
import { page, options, back, str, need, num, type App, type C } from '../web.ts';
import { subjects } from '../config.ts';
import { isMember, Oops } from '../questions.ts';
import { has, type User } from '../auth.ts';
import { sendEmail } from '../email.ts';
import { audit } from './office.ts';
import { clean, writers } from './members.ts';
import type { Q, Row } from '../db.ts';

export const kinds: Record<string, [string, string]> = {
  time: ['Offer your time', 'Tell us how many hours you can give, and what you can help with.'],
  guide: ['Share a guide', 'Write what you know in simple steps. A second person checks it before it goes live.'],
  activity: ['Share an activity', 'Tell people about something you did or plan to do, such as a community help day.'],
};
export const offerStatus: Record<string, string> = { sent: 'Being read', accepted: 'Accepted', refused: 'Not used', withdrawn: 'Taken back' };
/** Verified members and approved experts can offer something. Nothing is public until the office team has checked it. */
export const canOffer = async (db: Q, u: User) => has(u, 'expert') || await isMember(db, u.email);

export function offerPages(app: App) {
  const giver = async (c: C) => { const u = need(c); if (!await canOffer(c.db, u)) throw new Oops('Verified members and approved experts can do this. You are always welcome to ask your own question.', 403); return u };
  const form = (c: C, k: string, v: Record<string, string> = {}, error = '') => page(c, { title: kinds[k][0], area: 'account', error, status: error ? 400 : 200, body: h`<p><a href="/account/contributions">Back to my contributions</a></p><h1>${kinds[k][0]}</h1><p class="lead">${kinds[k][1]}</p><form class="card form" method="post"><label>Title<input name="title" required minlength="5" maxlength="140" value="${v.title}"></label><label>Subject<select name="subject" required>${options(subjects, v.subject, 'Choose')}</select></label>
${k === 'time' ? h`<label>Hours each month<input name="hours" type="number" inputmode="numeric" min="1" max="100" required value="${v.hours}"></label>` : ''}<label>${k === 'guide' ? 'The steps' : 'Details'}<textarea name="body" rows="${k === 'guide' ? 12 : 5}" required maxlength="8000">${v.body}</textarea></label>${k === 'guide' ? h`<label>Sources, one on each line<textarea name="sources" rows="3" required maxlength="2000" placeholder="Name of the page https://www.example.gov.in">${v.sources}</textarea></label>` : ''}<p class="fine">Leave out names, phone numbers and anything that shows who a client is.</p><button class="btn">Send to the office team</button></form>` });
  app.get('/account/offer/:kind', async (c, _b, p) => { await giver(c); if (!Object.hasOwn(kinds, p.kind)) throw new Oops('We could not find this page.', 404); return form(c, p.kind) });
  app.post('/account/offer/:kind', async (c, b, p) => {
    const u = await giver(c), k = p.kind; if (!Object.hasOwn(kinds, k)) throw new Oops('We could not find this page.', 404);
    const v = { title: str(b, 'title', 140), subject: str(b, 'subject'), body: str(b, 'body', 8000), sources: k === 'guide' ? str(b, 'sources', 2000) : '', hours: k === 'time' ? String(num(b.hours)) : '' };
    try {
      clean(v.title, 5); clean(v.body, k === 'guide' ? 80 : 20);
      if (!Object.hasOwn(subjects, v.subject)) throw new Oops('Choose a subject.');
      if (k === 'time' && !(Number(v.hours) >= 1 && Number(v.hours) <= 100)) throw new Oops('Choose between 1 and 100 hours.');
      if (k === 'guide' && !/https?:\/\//.test(v.sources)) throw new Oops('Add a link to at least one source.');
      if ((await c.db.one(`SELECT count(*)::int n FROM offers WHERE user_id=$1 AND status='sent'`, [u.id]))!.n >= 5) throw new Oops('Five of your offers are still being read. Please wait for a reply.');
    } catch (e) { if (e instanceof Oops) return form(c, k, v, e.message); throw e }
    await c.db.tx(async t => {
      await t.q(`INSERT INTO offers(user_id,kind,title,subject,body,sources,hours) VALUES($1,$2,$3,$4,$5,$6,$7)`, [u.id, k, v.title, v.subject, v.body, v.sources, Number(v.hours) || 0]);
      for (const w of await writers(t)) if (w.email !== u.email) await sendEmail(t, w.email, 'Someone offered to help', `${kinds[k][0]}: ${v.title}`, '/office/offers', 'Read the offer');
    });
    return back(c, '/account/contributions', 'sent');
  });
  app.post('/account/offers/:id/back', async (c, _b, p) => {
    const u = need(c); if (!await c.db.one(`UPDATE offers SET status='withdrawn',decided_at=now() WHERE id=$1 AND user_id=$2 AND (status='sent' OR (kind='time' AND status='accepted')) RETURNING id`, [num(p.id), u.id])) throw new Oops('This offer can no longer be taken back.', 409);
    return back(c, '/account/contributions', 'done');
  });

  app.get('/office/offers', async c => {
    const u = need(c, 'content'), l = await c.db.q(`SELECT o.*,u.name,u.profession,u.district,u.email,w.name decider FROM offers o JOIN users u ON u.id=o.user_id LEFT JOIN users w ON w.id=o.by_id WHERE o.status<>'withdrawn' ORDER BY o.id DESC LIMIT 200`);
    const card = (o: Row) => h`<article class="card"><p class="by"><b>${o.name || 'A member'}${o.profession ? `, ${o.profession}` : ''}${o.district ? `, ${o.district}` : ''}</b><time>${when(o.created_at)}</time></p><p><span class="tag">${kinds[o.kind][0]}</span> ${subjects[o.subject]}${o.hours ? `, ${o.hours} hours each month` : ''}</p><h3>${o.title}</h3>${prose(o.body)}${o.sources ? sources(o.sources) : ''}`;
    const [fresh, time, done] = [l.filter(o => o.status === 'sent'), l.filter(o => o.kind === 'time' && o.status === 'accepted'), l.filter(o => o.status !== 'sent' && !(o.kind === 'time' && o.status === 'accepted'))];
    return page(c, { title: 'Offers from members', area: 'team', body: h`<h1>Offers from members</h1><p class="lead">A guide or activity you accept becomes a draft. It still goes through the usual checks before it is public.</p>
<h2>To read</h2>${fresh.length ? fresh.map(o => h`${card(o)}${o.user_id === u.id ? h`<p class="fine">This is your own offer, so a colleague decides.</p>` : h`<form class="form" method="post" action="/office/offers/${o.id}"><label>Note to the person<input name="note" maxlength="400" placeholder="Needed if you do not use it"></label><div class="row"><button class="btn" name="do" value="accept">Accept</button><button class="btn line" name="do" value="refuse">Do not use it</button></div></form>`}</article>`) : h`<p>Nothing to read.</p>`}
<h2>People who give their time</h2>${time.length ? h`<div class="scroll"><table><thead><tr><th>Person</th><th>Subject</th><th>Hours each month</th><th>Since</th></tr></thead><tbody>${time.map(o => h`<tr><td><a href="mailto:${o.email}">${o.name || o.email}</a><br><small>${o.title}</small></td><td>${subjects[o.subject]}</td><td>${o.hours}</td><td>${day(o.decided_at)}</td></tr>`)}</tbody></table></div>` : h`<p>Nobody yet.</p>`}
${done.length ? h`<h2>Decided</h2><ul class="lines">${done.slice(0, 30).map(o => h`<li><span><b>${o.title}</b>. ${offerStatus[o.status]}${o.decider ? ` by ${o.decider}` : ''}${o.link ? h`. <a href="${o.link}">Open the draft</a>` : ''}</span><time>${day(o.decided_at)}</time></li>`)}</ul>` : ''}` });
  });
  app.post('/office/offers/:id', async (c, b, p) => {
    const u = need(c, 'content'), ok = b.do === 'accept', note = str(b, 'note', 400);
    if (!ok && note.length < 5) throw new Oops('Tell the person why you will not use it.');
    const link = await c.db.tx(async t => {
      const o = await t.one(`SELECT o.*,u.email,u.name FROM offers o JOIN users u ON u.id=o.user_id WHERE o.id=$1 AND o.status='sent' FOR UPDATE OF o`, [num(p.id)]);
      if (!o) throw new Oops('Someone has already decided this.', 409);
      if (o.user_id === u.id) throw new Oops('A colleague must decide about your own offer.', 403);
      let link = '';
      if (ok && o.kind === 'guide') {
        const g = await t.one(`INSERT INTO guides(slug,title,subject,summary,body,sources,published) VALUES($1,$2,$3,$4,$5,$6,false) RETURNING id`, [`${slugify(o.title).slice(0, 60)}-m${o.id}`, o.title, o.subject, o.body.split('\n')[0].slice(0, 200), o.body, o.sources]); link = '/office/guide/' + g!.id;
      }
      if (ok && o.kind === 'activity') { const x = await t.one(`INSERT INTO posts(kind,title,body,published) VALUES('update',$1,$2,false) RETURNING id`, [o.title, o.body]); link = '/office/post/' + x!.id }
      await t.q(`UPDATE offers SET status=$2,note=$3,by_id=$4,link=$5,decided_at=now() WHERE id=$1`, [o.id, ok ? 'accepted' : 'refused', note, u.id, link]);
      if (o.email) await sendEmail(t, o.email, ok ? 'Thank you: we accepted your offer' : 'About your offer', `${o.title}${note ? `\n\n${note}` : ''}${ok && link ? '\n\nWe check it once more before it goes on the website.' : ''}`, '/account/contributions', 'See your contributions');
      await audit(t, u.id, ok ? 'accepted offer' : 'refused offer', 'offer ' + o.id, note);
      return link;
    });
    return back(c, link || '/office/offers', 'done');
  });
}
