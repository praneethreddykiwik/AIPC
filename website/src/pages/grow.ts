import { h, raw, prose, sources, day, when } from '../html.ts';
import { page, hero, options, back, str, need, num, type App, type C } from '../web.ts';
import { subjects } from '../config.ts';
import { isMember, Oops } from '../questions.ts';
import { sendEmail } from '../email.ts';
import { audit } from './office.ts';
import { canOffer } from './offers.ts';
import { clean, writers } from './members.ts';
import type { Q, Row } from '../db.ts';

/** Mentoring and the learning hub. */
const mentorStatus: Record<string, string> = { sent: 'Being read', approved: 'Open', refused: 'Not accepted', paused: 'Paused' }, pairStatus: Record<string, string> = { asked: 'Waiting for a reply', active: 'Working together', declined: 'Not this time', ended: 'Ended' };
export const topics: Record<string, string> = { policy: 'How policy works', constitution: 'The Constitution', communication: 'Speaking and writing', leadership: 'Leading a team' };

export function growPages(app: App) {
  // ---------- Mentoring ----------
  const joined = async (c: C) => { const u = need(c), member = await isMember(c.db, u.email); if (!member && !await canOffer(c.db, u)) throw new Oops('Mentoring is for verified members and approved experts. You are always welcome to ask your own question.', 403); return { u, member } };
  const list = async (c: C, error = '') => {
    const { u, member } = await joined(c), f = c.req.query as any, sub = Object.hasOwn(subjects, f.subject ?? '') ? f.subject as string : '';
    const [l, me, pairs] = await Promise.all([
      c.db.q(`SELECT m.*,u.name,u.profession,CASE WHEN u.show_district THEN u.district ELSE '' END place,m.places-(SELECT count(*)::int FROM pairs p WHERE p.mentor_id=m.user_id AND p.status='active') free FROM mentors m JOIN users u ON u.id=m.user_id WHERE m.status='approved' AND u.closed_at IS NULL AND u.paused_at IS NULL AND ($1='' OR m.subject=$1) ORDER BY m.created_at`, [sub]),
      c.db.one(`SELECT * FROM mentors WHERE user_id=$1`, [u.id]),
      c.db.q(`SELECT p.*,a.name mentor,b.name learner,b.profession FROM pairs p JOIN users a ON a.id=p.mentor_id JOIN users b ON b.id=p.learner_id WHERE $1 IN(p.mentor_id,p.learner_id) ORDER BY p.status IN('asked','active') DESC,p.id DESC LIMIT 30`, [u.id])]);
    const open = new Set(pairs.filter(p => p.learner_id === u.id && ['asked', 'active'].includes(p.status)).map(p => p.mentor_id));
    return page(c, { title: 'Mentoring', area: 'account', error, status: error ? 400 : 200, body: h`<h1>Mentoring</h1><p class="lead">Learn from someone with deeper experience in your field. Either person may end the arrangement at any time.</p>
${pairs.length ? h`<h2>My mentoring</h2>${pairs.map(p => h`<a class="card link qrow" href="/mentors/pair/${p.id}"><div><h3>${p.mentor_id === u.id ? `You help ${p.learner || 'a member'}` : `${p.mentor || 'A member'} helps you`}</h3><p data-as-written>${p.goal}</p></div><span class="tag ${p.status === 'active' ? 'solved' : p.status === 'asked' ? 'waiting' : 'new'}">${pairStatus[p.status]}</span></a>`)}` : ''}
<h2>Find a mentor</h2><nav class="pills" aria-label="Subjects"><a href="/mentors"${sub ? '' : raw(' aria-current="true"')}>All</a>${Object.entries(subjects).map(([k, t]) => h`<a href="/mentors?subject=${k}"${k === sub ? raw(' aria-current="true"') : ''}>${t}</a>`)}</nav>
${l.length ? l.map(m => h`<article class="card"><div class="qrow"><div><h3>${m.name}</h3><p>${[m.profession, m.place, subjects[m.subject]].filter(Boolean).join(', ')}</p></div><span class="tag ${m.free > 0 ? 'solved' : 'new'}">${m.free > 0 ? 'Has an open place' : 'Full now'}</span></div><div data-as-written>${prose(m.about)}</div>${m.user_id === u.id ? h`<p class="fine">This is you.</p>` : open.has(m.user_id) ? h`<p class="fine">You already asked this person.</p>` : m.free > 0 && member ? h`<details><summary>Ask ${m.name}</summary><form class="form" method="post" action="/mentors/ask/${m.user_id}"><label>What do you want to get better at?<textarea name="goal" rows="3" required minlength="15" maxlength="500"></textarea></label><p class="fine">The mentor sees your name and profession.</p><button class="btn">Send</button></form></details>` : ''}</article>`) : h`<div class="empty"><h3>No mentor here yet</h3><p>Try another subject, or be the first.</p></div>`}
<h2>Be a mentor</h2>${me ? h`<p><span class="tag">${mentorStatus[me.status]}</span>${me.note ? h` <span data-as-written>${me.note}</span>` : ''}</p>` : ''}<form class="card form" method="post"><label>Subject<select name="subject" required>${options(subjects, me?.subject, 'Choose')}</select></label><label>What can you help with?<textarea name="about" rows="4" required minlength="30" maxlength="800">${me?.about}</textarea></label><label>How many people at one time?<input type="number" name="places" min="1" max="5" required value="${me?.places ?? 1}"></label><p class="fine">Members see your name and profession. The office team reads this first.</p><div class="row"><button class="btn">${me ? 'Save and send again' : 'Send to the office team'}</button>${me && ['approved', 'paused'].includes(me.status) ? h`<button class="btn line" name="do" value="${me.status === 'paused' ? 'resume' : 'pause'}" formnovalidate>${me.status === 'paused' ? 'Take new people again' : 'Take no new people'}</button>` : ''}</div></form>` });
  };
  app.get('/mentors', c => list(c));
  app.post('/mentors', async (c, b) => {
    const { u } = await joined(c), about = str(b, 'about', 800), places = num(b.places);
    if (['pause', 'resume'].includes(b.do)) { await c.db.q(`UPDATE mentors SET status=$2 WHERE user_id=$1 AND status=$3`, [u.id, b.do === 'pause' ? 'paused' : 'approved', b.do === 'pause' ? 'approved' : 'paused']); return back(c, '/mentors', 'saved') }
    try { clean(about, 30); if (!Object.hasOwn(subjects, b.subject ?? '')) throw new Oops('Choose a subject.'); if (places < 1 || places > 5) throw new Oops('Choose between 1 and 5 people.'); if (!u.name) throw new Oops('Add your name to your profile first.') } catch (e) { if (e instanceof Oops) return list(c, e.message); throw e }
    await c.db.tx(async t => {
      await t.q(`INSERT INTO mentors(user_id,subject,about,places) VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET subject=excluded.subject,about=excluded.about,places=excluded.places,status='sent',note=''`, [u.id, b.subject, about, places]);
      for (const w of await writers(t)) if (w.email !== u.email) await sendEmail(t, w.email, 'Someone wants to be a mentor', `Subject: ${subjects[b.subject]}`, '/office/mentors', 'Read it');
    });
    return back(c, '/mentors', 'sent');
  });
  app.post('/mentors/ask/:id', async (c, b, p) => {
    const { u, member } = await joined(c), id = num(p.id), goal = str(b, 'goal', 500);
    if (!member) throw new Oops('Only verified members can ask for a mentor.', 403);
    try {
      clean(goal, 15);
      await c.db.tx(async t => {
        const m = await t.one(`SELECT m.*,u.email FROM mentors m JOIN users u ON u.id=m.user_id WHERE m.user_id=$1 AND m.status='approved' AND u.closed_at IS NULL AND u.paused_at IS NULL FOR UPDATE OF m`, [id]);
        if (!m || id === u.id) throw new Oops('This mentor is not open now.');
        await t.one(`SELECT id FROM users WHERE id=$1 FOR UPDATE`, [u.id]);
        if ((await t.one(`SELECT count(*)::int n FROM pairs WHERE learner_id=$1 AND status IN('asked','active')`, [u.id]))!.n >= 2) throw new Oops('You can have two mentors at one time. End one first.');
        if (await t.one(`SELECT 1 FROM pairs WHERE mentor_id=$1 AND learner_id=$2 AND status IN('asked','active')`, [id, u.id])) throw new Oops('You already asked this person.');
        const x = await t.one(`INSERT INTO pairs(mentor_id,learner_id,goal) VALUES($1,$2,$3) RETURNING id`, [id, u.id, goal]);
        await sendEmail(t, m.email, 'A member asks you to be their mentor', 'Please read what they want to learn, then say yes or no.', '/mentors/pair/' + x!.id, 'Read the request');
      });
    } catch (e) { if (e instanceof Oops) return list(c, e.message); throw e }
    return back(c, '/mentors', 'sent');
  });
  /** Only the two people can open their page. Not the office team, and not an admin. */
  const pair = async (c: C, id: number) => { const u = need(c), x = await c.db.one(`SELECT p.*,a.name mentor,a.email mentor_email,b.name learner,b.email learner_email,b.profession FROM pairs p JOIN users a ON a.id=p.mentor_id JOIN users b ON b.id=p.learner_id WHERE p.id=$1 AND $2 IN(p.mentor_id,p.learner_id)`, [id, u.id]); if (!x) throw new Oops('We could not find this page.', 404); return { u, x, teach: x.mentor_id === u.id } };
  const show = async (c: C, id: number, error = '', typed = '') => {
    const { u, x, teach } = await pair(c, id), l = await c.db.q(`SELECT * FROM pair_notes WHERE pair_id=$1 ORDER BY id`, [id]), other = (teach ? x.learner : x.mentor) || 'A member';
    return page(c, { title: 'Mentoring with ' + other, area: 'account', error, status: error ? 400 : 200, body: h`<p><a href="/mentors">Back to mentoring</a></p><h1>Mentoring with ${other}</h1><p><span class="tag">${pairStatus[x.status]}</span> Only you two can read this page.</p><div class="card"><h2>The goal</h2><p data-as-written>${x.goal}</p>${teach && x.profession ? h`<p class="fine">${other} works as: ${x.profession}</p>` : ''}</div>
${x.status === 'asked' ? teach ? h`<form class="row" method="post"><button class="btn" name="do" value="yes">Yes, I will help</button><button class="btn line" name="do" value="no">Not this time</button></form>` : h`<p>We told ${other}. You get an email when they reply.</p>` : ''}
${l.map(n => h`<article class="card post"><p class="by"><b>${n.user_id === u.id ? 'You' : other}</b><time>${when(n.created_at)}</time></p><div data-as-written>${prose(n.body)}</div></article>`)}
${x.status === 'active' ? h`<form class="card form" method="post"><label>Write a message<textarea name="body" rows="4" required maxlength="3000">${typed}</textarea></label><p class="fine">Leave out phone numbers and emails. Meet for the first time in a public place or at an AIPC event.</p><button class="btn" name="do" value="say">Send</button></form><details class="card"><summary><b>Stop the mentoring</b></summary><form method="post"><p>You do not need to give a reason. The messages stay readable for you both.</p><button class="btn line" name="do" value="end">Stop</button></form></details>` : ''}<p class="fine"><a href="/complaints">Not satisfied with our response? Please tell us.</a></p>` });
  };
  app.get('/mentors/pair/:id', (c, _b, p) => show(c, num(p.id)));
  app.post('/mentors/pair/:id', async (c, b, p) => {
    const id = num(p.id), { u, x, teach } = await pair(c, id), what = String(b.do), link = '/mentors/pair/' + id, to = teach ? x.learner_email : x.mentor_email, body = str(b, 'body', 3000);
    try {
      if (what === 'say') clean(body, 2);
      await c.db.tx(async t => {
        const now = await t.one(`SELECT status FROM pairs WHERE id=$1 FOR UPDATE`, [id]), tell = (s: string, m: string) => to ? sendEmail(t, to, s, m, link, 'Open the page') : null;
        if (what === 'yes' && teach && now!.status === 'asked') {
          const m = await t.one(`SELECT places FROM mentors WHERE user_id=$1 FOR UPDATE`, [u.id]), busy = await t.one(`SELECT count(*)::int n FROM pairs WHERE mentor_id=$1 AND status='active'`, [u.id]);
          if (!m || busy!.n >= m.places) throw new Oops('All your places are taken. End one, or raise the number on the mentoring page.');
          await t.q(`UPDATE pairs SET status='active' WHERE id=$1`, [id]); await tell('Your mentor said yes', 'You can write to each other now.');
        } else if (what === 'no' && teach && now!.status === 'asked') { await t.q(`UPDATE pairs SET status='declined',ended_at=now() WHERE id=$1`, [id]); await tell('Your mentor cannot help this time', 'You can ask someone else.') }
        else if (what === 'end' && now!.status === 'active') { await t.q(`UPDATE pairs SET status='ended',ended_at=now() WHERE id=$1`, [id]); await tell('The mentoring has ended', 'The other person stopped it. The messages stay readable for you both.') }
        else if (what === 'say' && now!.status === 'active') { await t.q(`INSERT INTO pair_notes(pair_id,user_id,body) VALUES($1,$2,$3)`, [id, u.id, body]); await tell('A new message about your mentoring', 'Sign in to read it.') }
        else throw new Oops('This cannot be done now.', 409);
      });
    } catch (e) { if (e instanceof Oops) return show(c, id, e.message, body); throw e }
    return back(c, link, what === 'say' ? 'sent' : 'done');
  });
  app.get('/office/mentors', async c => {
    const u = need(c, 'mentors'), l = await c.db.q(`SELECT m.*,u.name,u.profession,u.district,(SELECT count(*)::int FROM pairs p WHERE p.mentor_id=m.user_id AND p.status='active') busy FROM mentors m JOIN users u ON u.id=m.user_id ORDER BY m.status<>'sent',m.created_at`);
    return page(c, { title: 'Mentors', area: 'team', body: h`<h1>Mentors</h1><p class="lead">Read what each person offers before members can see it. You never see what a mentor and a member write to each other.</p>${l.length ? l.map(m => h`<article class="card"><div class="qrow"><div><h3>${m.name}</h3><p>${[m.profession, m.district, subjects[m.subject]].filter(Boolean).join(', ')}. ${m.busy} of ${m.places} places used.</p></div><span class="tag ${m.status === 'approved' ? 'solved' : m.status === 'sent' ? 'waiting' : 'new'}">${m.status === 'sent' ? 'To decide' : mentorStatus[m.status]}</span></div><div data-as-written>${prose(m.about)}</div>${m.user_id === u.id ? h`<p class="fine">This is you, so a colleague decides.</p>` : h`<form class="form" method="post" action="/office/mentors/${m.user_id}"><label>Note to the person<input name="note" maxlength="300" placeholder="Needed if you say no"></label><div class="row">${m.status === 'approved' ? '' : h`<button class="btn" name="do" value="yes">Accept</button>`}${m.status === 'refused' ? '' : h`<button class="btn line" name="do" value="no">${m.status === 'sent' ? 'Say no' : 'Take off the list'}</button>`}</div></form>`}</article>`) : h`<div class="empty"><h2>Nobody yet</h2></div>`}` });
  });
  app.post('/office/mentors/:id', async (c, b, p) => {
    const u = need(c, 'mentors'), id = num(p.id), ok = b.do === 'yes', note = str(b, 'note', 300);
    if (id === u.id) throw new Oops('A colleague must decide about you.', 403); if (!ok && note.length < 5) throw new Oops('Tell the person why.');
    await c.db.tx(async t => { const m = await t.one(`UPDATE mentors m SET status=$2,note=$3,by_id=$4 FROM users u WHERE u.id=m.user_id AND m.user_id=$1 RETURNING u.email,u.name`, [id, ok ? 'approved' : 'refused', note, u.id]); if (!m) throw new Oops('Person not found.', 404); if (m.email) await sendEmail(t, m.email, ok ? 'You are now a mentor' : 'About your offer to be a mentor', ok ? 'Members can ask you now. You decide each time.' : note, '/mentors', 'Open mentoring'); await audit(t, u.id, ok ? 'accepted mentor' : 'refused mentor', m.name, note) });
    return back(c, '/office/mentors', 'done');
  });

  // ---------- Learning hub ----------
  app.get('/learn', async c => {
    const [l, d] = await Promise.all([c.db.kept.q(`SELECT id,topic,title,summary,minutes FROM lessons WHERE status='live' ORDER BY topic,id`), c.user ? c.db.q(`SELECT lesson_id FROM learned WHERE user_id=$1`, [c.user.id]) : []]), done = new Set(d.map(x => x.lesson_id));
    return page(c, { title: 'Learning hub', body: h`${hero('Learn in ten minutes', 'Short lessons on how the country is run, and how to speak, write and lead.')}<div class="wrap sect">${l.length ? h`<p class="lead">${c.user ? `You finished ${l.filter(x => done.has(x.id)).length} of ${l.length} lessons.` : h`Everyone can read these. <a href="/signin?next=/learn">Sign in</a> to keep your place.`}</p>` : ''}${Object.entries(topics).map(([k, t]) => { const m = l.filter(x => x.topic === k); return m.length ? h`<h2>${t}</h2><div class="grid three">${m.map(x => h`<a class="card link" href="/learn/${x.id}"><small>${x.minutes} minutes${done.has(x.id) ? h` <b>Finished</b>` : ''}</small><h3>${x.title}</h3><p>${x.summary}</p></a>`)}</div>` : '' })}${l.length ? '' : h`<div class="empty"><h2>Lessons are on the way</h2></div>`}</div>` });
  });
  app.get('/learn/:id', async (c, _b, p) => {
    const x = await c.db.kept.one(`SELECT * FROM lessons WHERE id=$1 AND status='live'`, [num(p.id)]); if (!x) throw new Oops('We could not find this lesson.', 404);
    const [done, next] = await Promise.all([c.user ? c.db.one(`SELECT 1 FROM learned WHERE user_id=$1 AND lesson_id=$2`, [c.user.id, x.id]) : null, c.db.kept.one(`SELECT id,title FROM lessons WHERE status='live' AND (topic,id)>($1,$2) ORDER BY topic,id LIMIT 1`, [x.topic, x.id])]);
    return page(c, { title: x.title, body: h`${hero(x.title, x.summary)}<div class="wrap read"><article class="prose"><p class="fine">${topics[x.topic]}. ${x.minutes} minutes. Changed ${day(x.updated_at)}.</p>${prose(x.body)}${x.sources ? h`<h2>Sources</h2>${sources(x.sources)}` : ''}</article><aside><div class="card">${done ? h`<h2>Finished</h2><p>You read this lesson.</p>` : c.user ? h`<h2>Done reading?</h2><form method="post"><button class="btn">Mark as finished</button></form>` : h`<h2>Keep your place</h2><p><a href="/signin?next=/learn/${x.id}">Sign in</a> to mark lessons as finished.</p>`}</div>${next ? h`<a class="card link" href="/learn/${next.id}"><small>Next lesson</small><h3>${next.title}</h3></a>` : ''}<p><a href="/learn">All lessons</a></p></aside></div>` });
  });
  app.post('/learn/:id', async (c, _b, p) => { const u = need(c), id = num(p.id); if (!await c.db.one(`SELECT 1 FROM lessons WHERE id=$1 AND status='live'`, [id])) throw new Oops('We could not find this lesson.', 404); await c.db.q(`INSERT INTO learned(user_id,lesson_id) VALUES($1,$2) ON CONFLICT DO NOTHING`, [u.id, id]); return back(c, '/learn/' + id, 'done') });
  app.get('/office/lessons', async c => {
    const u = need(c, 'lessons'), l = await c.db.q(`SELECT l.*,(SELECT count(*)::int FROM learned d WHERE d.lesson_id=l.id) n FROM lessons l ORDER BY status<>'waiting',topic,id`);
    return page(c, { title: 'Lessons', area: 'team', body: h`<h1>Lessons</h1><p class="lead">A second person approves each lesson. When you change a live lesson, it leaves the site until a colleague approves it again.</p><p><a class="btn" href="/office/lessons/new">Write a lesson</a></p>${l.map(x => h`<a class="card link qrow" href="/office/lessons/${x.id}"><div><h3>${x.title}</h3><p>${topics[x.topic]}. Finished by ${x.n}.</p></div><span class="tag ${x.status === 'live' ? 'solved' : x.note ? 'late' : 'waiting'}">${x.status === 'live' ? 'Published' : x.status === 'off' ? 'Taken down' : x.note ? 'Please change' : x.by_id === u.id ? 'With a colleague' : 'To approve'}</span></a>`)}` });
  });
  const edit = (c: C, x: Row, error = '') => page(c, { title: x.id ? 'Edit lesson' : 'New lesson', area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/office/lessons">Back to lessons</a></p><h1>${x.id ? 'Edit lesson' : 'New lesson'}</h1>${x.note ? h`<p class="note bad"><b>A colleague asks for a change:</b> ${x.note}</p>` : ''}
${x.id && x.status === 'waiting' && x.by_id !== c.user!.id ? h`<form class="card form" method="post" action="/office/lessons/${x.id}/check"><h2>Approve this lesson?</h2><p>Read the text below. Check each fact against its source. It must be fair to every party.</p><label>What should change?<input name="note" maxlength="300" placeholder="Needed if you send it back"></label><div class="row"><button class="btn" name="do" value="yes">Approve and publish</button><button class="btn line" name="do" value="no">Send it back</button></div></form>` : ''}
<form class="card form" method="post"><label>Topic<select name="topic" required>${options(topics, x.topic, 'Choose')}</select></label><label>Title<input name="title" required maxlength="140" value="${x.title}"></label><label>One line about it<input name="summary" required maxlength="200" value="${x.summary}"></label><label>Minutes to read<input type="number" name="minutes" min="1" max="60" required value="${x.minutes ?? 5}"></label><label>Text<textarea name="body" rows="14" required maxlength="12000">${x.body}</textarea></label><label>Sources, one on each line<textarea name="sources" rows="3" maxlength="2000">${x.sources}</textarea></label><div class="row"><button class="btn">Send for approval</button>${x.status === 'live' ? h`<button class="btn line" name="do" value="off" formnovalidate>Take it down</button>` : ''}</div></form>` });
  app.get('/office/lessons/new', c => { need(c, 'lessons'); return edit(c, {}) });
  app.get('/office/lessons/:id', async (c, _b, p) => { need(c, 'lessons'); const x = await c.db.one(`SELECT * FROM lessons WHERE id=$1`, [num(p.id)]); if (!x) throw new Oops('We could not find this lesson.', 404); return edit(c, x) });
  app.post('/office/lessons/:id', async (c, b, p) => {
    const u = need(c, 'lessons'), id = p.id === 'new' ? 0 : num(p.id), old = id ? await c.db.one(`SELECT * FROM lessons WHERE id=$1`, [id]) : null; if (p.id !== 'new' && !old) throw new Oops('We could not find this lesson.', 404);
    if (b.do === 'off' && old) { await c.db.q(`UPDATE lessons SET status='off' WHERE id=$1`, [id]); await audit(c.db, u.id, 'took down lesson', old.title); return back(c, '/office/lessons', 'saved') }
    const v = { topic: str(b, 'topic'), title: str(b, 'title', 140), summary: str(b, 'summary'), body: str(b, 'body', 12000), sources: str(b, 'sources', 2000), minutes: num(b.minutes) };
    if (!Object.hasOwn(topics, v.topic) || !v.title || !v.summary || v.body.length < 80 || !v.minutes || v.minutes > 60) return edit(c, { ...old, ...v }, 'Please fill in every part.');
    const a = [v.topic, v.title, v.summary, v.body, v.sources, v.minutes, u.id];
    if (id) await c.db.q(`UPDATE lessons SET topic=$1,title=$2,summary=$3,body=$4,sources=$5,minutes=$6,by_id=$7,status='waiting',note='',checked_by=NULL,updated_at=now() WHERE id=$8`, [...a, id]); else await c.db.q(`INSERT INTO lessons(topic,title,summary,body,sources,minutes,by_id) VALUES($1,$2,$3,$4,$5,$6,$7)`, a);
    await audit(c.db, u.id, 'saved lesson', v.title); return back(c, '/office/lessons', 'waiting');
  });
  app.post('/office/lessons/:id/check', async (c, b, p) => {
    const u = need(c, 'lessons'), ok = b.do === 'yes', note = str(b, 'note', 300); if (!ok && note.length < 5) throw new Oops('Write what should change.');
    const x = await c.db.one(`UPDATE lessons SET status=CASE WHEN $2 THEN 'live' ELSE 'waiting' END,note=$3,checked_by=CASE WHEN $2 THEN $4::int END WHERE id=$1 AND status='waiting' AND by_id IS DISTINCT FROM $4::int RETURNING title`, [num(p.id), ok, ok ? '' : note, u.id]);
    if (!x) throw new Oops('A different person must approve this lesson.', 403);
    await audit(c.db, u.id, ok ? 'approved lesson' : 'sent back lesson', x.title, note); return back(c, '/office/lessons', ok ? 'published' : 'back');
  });
}
/** Ends mentoring and removes this person's own words when they close their account. */
export async function leaveMentoring(t: Q, id: number) {
  await t.q(`DELETE FROM mentors WHERE user_id=$1`, [id]); await t.q(`UPDATE pairs SET status='ended',ended_at=now() WHERE $1 IN(mentor_id,learner_id) AND status IN('asked','active')`, [id]);
  await t.q(`UPDATE pairs SET goal='The person closed their account.' WHERE learner_id=$1`, [id]); await t.q(`DELETE FROM pair_notes WHERE user_id=$1`, [id]); await t.q(`DELETE FROM learned WHERE user_id=$1`, [id]);
}
