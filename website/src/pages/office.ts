import { h, raw, prose, sources, day, when, slugify } from '../html.ts';
import { page, options, back, str, list, need, num, isEmail, hero, type App, type C } from '../web.ts';
import { subjects, states, languages, newsLabels, roleNames, professions, config } from '../config.ts';
import { Oops, release } from '../questions.ts';
import { pageOf, sendEmail } from '../email.ts';
import { redact } from '../assist.ts';
import { signIn } from './account.ts';
import { eventSaved } from './civic.ts';
import { checkGive, dateIn, give, inviteByEmail, until, waitingRoles } from './roles.ts';
import type { Q } from '../db.ts';
import { dropPhoto, readForm, savePhoto } from '../media.ts';
import { eventPhoto } from '../sections.ts';
import { may, rights, strongRoles, type Right } from '../access.ts';
import type { User } from '../auth.ts';
import { facts, roles } from '../profiles.ts';
import { face, words } from './profile.ts';

export const audit = (t: Q, who: number, action: string, target: string, reason = '') => t.q(`INSERT INTO audit(actor_id,action,target,reason) VALUES($1,$2,$3,$4)`, [who, action, target, reason]);

export function officePages(app: App) {
  // Guides, events and updates
  app.get('/office/content', async c => {
    const u = need(c, 'content');
    const g = await c.db.q(`SELECT * FROM guides ORDER BY waiting IS NULL, published, updated_at DESC`), p = await c.db.q(`SELECT * FROM posts ORDER BY published, id DESC`);
    // Office staff see an answer only when its owner agreed that it may help others.
    const r = await c.db.q(`SELECT q.id,q.title,q.subject FROM questions q WHERE q.reuse_ok AND q.status IN('answered','solved') AND NOT EXISTS(SELECT 1 FROM guides g WHERE g.from_question=q.id) ORDER BY q.id DESC`);
    return page(c, { title: 'Guides and updates', area: 'team', body: h`<h1>Guides and updates</h1><p><a class="btn" href="/office/guide/new">Write a guide</a> <a class="btn line" href="/office/post/new?kind=event">Add an event</a> <a class="btn line" href="/office/post/new?kind=update">Add an update</a></p>
${r.length ? h`<h2>Answers that could help others</h2><p class="lead">These people agreed. We hide names, phone numbers and addresses we can find. Read it again yourself before you publish.</p>${r.map(q => h`<form class="card qrow" method="post" action="/office/reuse/${q.id}"><div><h3>${redact(q.title)}</h3><p>${subjects[q.subject]}</p></div><button class="btn line">Make a draft guide</button></form>`)}` : ''}
<h2>Guides</h2>${g.map(x => h`<a class="card link qrow" href="/office/guide/${x.id}"><div><h3>${x.title}</h3><p>${subjects[x.subject]}. Changed ${day(x.updated_at)}.${x.published && x.review_due ? ` Next check by ${day(x.review_due)}.` : ''}</p></div>${x.published && !(new Date(x.review_due) > new Date()) ? h`<span class="tag late">Check now</span>` : x.waiting ? h`<span class="tag ${x.waiting_note ? 'late' : 'waiting'}">${x.waiting_note ? 'Please change' : x.waiting_by === u.id ? 'With a colleague' : 'To approve'}</span>` : h`<span class="tag ${x.published ? 'solved' : 'new'}">${x.published ? 'Published' : 'Draft'}</span>`}</a>`)}
<h2>Events and updates</h2>${p.map(x => h`<a class="card link qrow" href="/office/post/${x.id}"><div><h3>${x.title}</h3><p>${x.kind === 'event' ? `Event, ${when(x.starts_at)}` : 'Update'}</p></div><span class="tag ${x.published ? 'solved' : 'new'}">${x.published ? 'Published' : 'Draft'}</span></a>`)}` });
  });
  app.post('/office/reuse/:id', async (c, _b, p) => {
    const u = need(c, 'content'), q = await c.db.one(`SELECT q.id,q.name,q.title,q.subject,m.body,m.sources FROM questions q JOIN messages m ON m.question_id=q.id AND m.kind='answer' WHERE q.id=$1 AND q.reuse_ok AND q.status IN('answered','solved') ORDER BY m.id DESC LIMIT 1`, [num(p.id)]);
    if (!q) throw new Oops('This answer cannot be reused.', 404);
    const g = await c.db.one(`INSERT INTO guides(slug,title,subject,summary,body,sources,from_question) VALUES($1,$2,$3,'',$4,$5,$6) RETURNING id`, [`${slugify(redact(q.title))}-${q.id}`, redact(q.title, [q.name]), q.subject, redact(q.body, [q.name]), q.sources, q.id]);
    await audit(c.db, u.id, 'made draft guide', 'guide ' + g!.id);
    return back(c, '/office/guide/' + g!.id);
  });
  const guide = async (c: C, g: any, error = '') => { const old = g.id ? await c.db.q(`SELECT v.*,u.name editor FROM guide_versions v LEFT JOIN users u ON u.id=v.editor_id WHERE guide_id=$1 ORDER BY v.id DESC LIMIT 20`, [g.id]) : [], others = Object.fromEntries((await c.db.q(`SELECT id,title FROM guides WHERE version_of IS NULL AND id<>$1 ORDER BY title`, [g.id])).map(x => [x.id, x.title])); return page(c, { title: g.id ? 'Edit guide' : 'Write a guide', area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/office/content">Back to guides</a></p><h1>${g.id ? 'Edit guide' : 'Write a guide'}</h1>${g.waiting ? g.waiting_note ? h`<p class="note bad"><b>Your colleague asks you to change this:</b> ${g.waiting_note}</p>` : h`<p class="note">This change waits for a colleague to approve it. ${g.waiting_by === c.user!.id ? 'If you save again, they see the newest text.' : h`<a href="/office/guide/${g.id}/check">Check it now</a>`}</p>` : ''}${g.from_question ? h`<p class="note bad">This draft started from a real answer. Remove names, places and anything that could show who asked.</p>` : ''}<form class="card form" method="post"><label>Title<input name="title" required maxlength="140" value="${g.title}"></label><label>Subject<select name="subject">${options(subjects, g.subject)}</select></label><div class="grid two2"><label>Place<select name="state">${options(states, g.state, 'All of India')}</select></label><label>Language<select name="language">${options(languages, g.language)}</select></label></div><label>Is this a translation of another guide?<select name="of">${options(others, String(g.version_of ?? ''), 'No')}</select><small>Readers can then switch between the two.</small></label><label>One-line summary<input name="summary" required maxlength="200" value="${g.summary}"></label><label>Guide<textarea name="body" rows="16" required maxlength="12000">${g.body}</textarea><small>Leave an empty line between paragraphs. “## ” makes a heading. “1. ” or “- ” makes a list.</small></label><label>Official sources, one on each line<textarea name="sources" rows="3" maxlength="2000">${g.sources}</textarea></label><div class="grid two2"><label>Who checked it?<input name="by" maxlength="140" value="${g.reviewed_by}" placeholder="Name and qualification"><small>Shown on the guide.</small></label><label>Check it again by<input type="date" name="due" value="${g.due ?? dateIn(g.review_due && new Date(g.review_due) > new Date() ? g.review_due : null, 6)}"><small>After this date the guide leaves search until someone checks it.</small></label></div>${g.published ? h`<label>Correction notice (only if the old text was wrong)<input name="correction" maxlength="300" value="${g.correction}" placeholder="We changed the notice period in step 3"><small>Shown at the top of the guide. Clear it when it is no longer needed.</small></label>` : ''}<label class="tick"><input type="checkbox" name="clean" value="1"><span>I checked the facts against the sources, and it holds no private details.</span></label><div class="row"><button class="btn" name="do" value="publish">Send for approval</button><button class="btn line" name="do" value="draft">${g.published ? 'Take it down' : 'Save draft'}</button></div></form><p class="fine">A colleague must approve the guide before anyone can read it.${g.published ? ' Until then the published text stays as it is.' : ''}</p>${old.length ? h`<h2>Saved versions</h2>${old.map(o => h`<details class="card"><summary>${when(o.created_at)}, ${o.editor ?? 'a former colleague'}</summary><h3>${o.title}</h3><p>${o.summary}</p><div class="prose">${prose(o.body)}</div></details>`)}` : ''}` }) };
  const blank = { id: 0, title: '', subject: 'business', summary: '', body: '', sources: '', reviewed_by: '', state: '', language: 'English', correction: '', published: false };
  app.get('/office/guide/:id', async (c, _b, p) => { need(c, 'content'); if (p.id === 'new') return guide(c, blank); const g = await c.db.one(`SELECT * FROM guides WHERE id=$1`, [num(p.id)]); if (!g) throw new Oops('Guide not found.', 404); return guide(c, g.waiting ? { ...g, ...g.waiting, review_due: g.waiting.due } : g) });
  app.post('/office/guide/:id', async (c, b, p) => {
    const u = need(c, 'content'), old = p.id === 'new' ? blank : await c.db.one(`SELECT * FROM guides WHERE id=$1`, [num(p.id)]);
    if (!old) throw new Oops('Guide not found.', 404);
    const v = { ...old, title: str(b, 'title', 140), subject: subjects[b.subject] ? b.subject : 'other', summary: str(b, 'summary'), body: str(b, 'body', 12000), sources: str(b, 'sources', 2000), reviewed_by: str(b, 'by', 140), due: str(b, 'due', 10), state: states.includes(b.state) ? b.state : '', language: languages.includes(b.language) ? b.language : 'English', correction: str(b, 'correction', 300), version_of: null as number | null }, pub = b.do === 'publish', due = until(v.due, 2), of = num(b.of) && await c.db.one(`SELECT id FROM guides WHERE id=$1 AND id<>$2 AND version_of IS NULL`, [num(b.of), old.id || 0]);
    v.version_of = of ? of.id : null;
    if (!v.title || !v.summary || v.body.length < 40) return guide(c, v, 'Add a title, a summary and the guide itself.');
    if (pub && b.clean !== '1') return guide(c, v, 'Tick the box to say you checked it before you publish.');
    if (pub && !v.reviewed_by) return guide(c, v, 'Write who checked the guide.');
    if (pub && !due) return guide(c, v, 'Choose the next check date. It must be within two years.');
    let id = old.id;
    const keep = JSON.stringify({ title: v.title, subject: v.subject, summary: v.summary, body: v.body, sources: v.sources, reviewed_by: v.reviewed_by, due: v.due, state: v.state, language: v.language, correction: v.correction });
    await c.db.tx(async t => {
      if (!id) id = (await t.one(`INSERT INTO guides(slug,title,subject,summary,body,sources) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`, [`${slugify(v.title)}-${Date.now().toString(36)}`, v.title, v.subject, v.summary, v.body, v.sources]))!.id;
      await t.q(`UPDATE guides SET version_of=$2 WHERE id=$1`, [id, v.version_of]);
      if (pub) {
        // The live text does not change here. A second person decides (see /check below).
        await t.q(`UPDATE guides SET waiting=$2,waiting_by=$3,waiting_at=now(),waiting_note='' WHERE id=$1`, [id, keep, u.id]);
        for (const x of await t.q(`SELECT DISTINCT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role=ANY($1::text[]) AND u.id<>$2`, [rights.content[2], u.id])) await sendEmail(t, x.email, `A guide is ready to approve: ${v.title}`, `${u.name} wrote or changed it. Please read it against its sources.`, `/office/guide/${id}/check`, 'Check the guide');
      } else await t.q(`UPDATE guides SET title=$2,subject=$3,summary=$4,body=$5,sources=$6,state=$7,language=$8,correction=$9,published=false,waiting=NULL,waiting_by=NULL,waiting_note='',updated_at=now() WHERE id=$1`, [id, v.title, v.subject, v.summary, v.body, v.sources, v.state, v.language, v.correction]);
      await t.q(`INSERT INTO guide_versions(guide_id,title,summary,body,sources,reviewed_by,editor_id) VALUES($1,$2,$3,$4,$5,$6,$7)`, [id, v.title, v.summary, v.body, v.sources, v.reviewed_by, u.id]);
      await audit(t, u.id, pub ? 'sent guide for approval' : old.published ? 'took guide down' : 'saved guide as draft', 'guide ' + id);
    });
    return back(c, '/office/content', pub ? 'waiting' : 'saved');
  });
  /** The second person. Whoever wrote the change can never approve it. */
  const checkGuide = async (c: C, id: number, error = '') => {
    const u = need(c, 'content'), g = await c.db.one(`SELECT g.*,u.name writer FROM guides g LEFT JOIN users u ON u.id=g.waiting_by WHERE g.id=$1 AND waiting IS NOT NULL AND waiting_note=''`, [id]);
    if (!g) throw new Oops('This guide is not waiting for approval.', 404);
    const v = g.waiting, own = g.waiting_by === u.id;
    return page(c, { title: 'Approve a guide', area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/office/content">Back to guides</a></p><h1>${v.title}</h1><p>${g.writer} sent this ${when(g.waiting_at)}. ${g.published ? 'It changes a guide that is live now.' : 'It is a new guide.'}</p><div class="split"><div><div class="card prose"><p><b>${v.summary}</b></p>${v.correction ? h`<p class="note bad">${v.correction}</p>` : ''}${prose(v.body)}<h3>Sources</h3>${v.sources ? sources(v.sources) : h`<p class="red">No source was given.</p>`}</div>${g.published ? h`<details class="card"><summary>The text that is live now</summary><h3>${g.title}</h3><div class="prose">${prose(g.body)}</div></details>` : ''}</div>
<div><dl class="facts card"><div><dt>Subject</dt><dd>${subjects[v.subject]}</dd></div><div><dt>Place</dt><dd>${v.state || 'All of India'}</dd></div><div><dt>Language</dt><dd>${v.language}</dd></div><div><dt>Facts checked by</dt><dd>${v.reviewed_by}</dd></div><div><dt>Check again by</dt><dd>${day(v.due)}</dd></div></dl>${own ? h`<p class="note">You wrote this change, so a colleague must approve it.</p>` : h`<form class="card form" method="post"><h2>Your decision</h2>${['The facts match the sources', 'It holds no private details', 'It is clear and fair to everyone'].map((x, i) => h`<label class="tick"><input type="checkbox" name="ck" value="${i}"><span>${x}</span></label>`)}<label>Note to the writer<textarea name="note" rows="3" maxlength="600" placeholder="Needed if you send it back"></textarea></label><div class="row"><button class="btn" name="do" value="approve">Approve and publish</button><button class="btn line" name="do" value="back">Send back</button></div></form>`}</div></div>` });
  };
  app.get('/office/guide/:id/check', (c, _b, p) => checkGuide(c, num(p.id)));
  app.post('/office/guide/:id/check', async (c, b, p) => {
    const u = need(c, 'content'), id = num(p.id), ok = b.do === 'approve', note = str(b, 'note', 600);
    if (ok && new Set(list(b, 'ck').filter(x => /^[0-2]$/.test(x))).size < 3) return checkGuide(c, id, 'Finish all three checks before you approve.');
    if (!ok && !note) return checkGuide(c, id, 'Tell the writer what to change.');
    await c.db.tx(async t => {
      const g = await t.one(`SELECT * FROM guides WHERE id=$1 AND waiting IS NOT NULL AND waiting_note='' FOR UPDATE`, [id]);
      if (!g) throw new Oops('Someone has already decided this.', 409);
      if (g.waiting_by === u.id) throw new Oops('You wrote this change, so a colleague must approve it.', 403);
      const v = g.waiting, due = until(v.due, 2);
      if (ok && !due) throw new Oops('The next check date has passed. Send it back so that the writer can choose a new one.');
      if (ok) await t.q(`UPDATE guides SET title=$2,subject=$3,summary=$4,body=$5,sources=$6,state=$7,language=$8,correction=$9,corrected_at=CASE WHEN $9='' THEN NULL WHEN $9<>correction THEN now() ELSE corrected_at END,reviewed_by=$10,reviewed_at=now(),review_due=$11,told_at=NULL,published=true,waiting=NULL,waiting_by=NULL,updated_at=now() WHERE id=$1`, [id, v.title, v.subject, v.summary, v.body, v.sources, v.state, v.language, v.correction, v.reviewed_by, due]);
      else await t.q(`UPDATE guides SET waiting_note=$2 WHERE id=$1`, [id, note]);
      await audit(t, u.id, ok ? 'approved guide' : 'sent guide back', 'guide ' + id, note);
      const w = g.waiting_by && await t.one(`SELECT email FROM users WHERE id=$1`, [g.waiting_by]);
      if (w?.email) await sendEmail(t, w.email, ok ? `Your guide is live: ${v.title}` : `Please change your guide: ${v.title}`, ok ? 'A colleague approved it.' : `Your colleague wrote: ${note}`, '/office/guide/' + id, 'Open the guide');
    });
    return back(c, '/office/content', ok ? 'published' : 'back');
  });
  const local = (d: any) => d ? new Date(+new Date(d) + 5.5 * 36e5).toISOString().slice(0, 16) : '';
  const post = async (c: C, x: any, error = '') => { const ch = await c.db.q(`SELECT id,name FROM chapters ORDER BY id`); return page(c, { title: x.kind === 'event' ? 'Event' : 'Update', area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/office/content">Back</a></p><h1>${x.id ? 'Edit' : 'Add'} ${x.kind === 'event' ? 'event' : 'update'}</h1><form class="card form" method="post"><input type="hidden" name="kind" value="${x.kind}"><label>Title<input name="title" required maxlength="140" value="${x.title}"></label>${x.kind === 'update' ? h`<label>Kind<select name="label">${options(newsLabels, x.label)}</select></label>` : ''}<label>Text<textarea name="body" rows="5" required maxlength="4000">${x.body}</textarea></label>${x.kind === 'event' ? h`<label>Date and time (India)<input type="datetime-local" name="at" required value="${x.at ?? local(x.starts_at)}"></label><label>Place<input name="place" required maxlength="140" value="${x.place}"></label><label>Chapter<select name="chapter">${options(Object.fromEntries(ch.map(k => [k.id, k.name])), String(x.chapter_id ?? ''), 'All')}</select></label><label>For one profession (optional)<select name="profession">${options(professions, x.profession, 'Everyone')}</select></label><label class="tick"><input type="checkbox" name="signup" value="1"${x.signup ? raw(' checked') : ''}><span>People sign up on the website.</span></label><label>Places (0 means no limit)<input type="number" name="places" min="0" max="100000" value="${x.places ?? 0}"></label>` : ''}${x.sent_at ? h`<p class="fine">Emailed to people on ${day(x.sent_at)}.</p>` : h`<label class="tick"><input type="checkbox" name="tell" value="1"><span>Email this to people who asked for updates. This happens once, when you publish.</span></label>`}<div class="row"><button class="btn" name="do" value="publish">Publish</button><button class="btn line" name="do" value="draft">${x.published ? 'Take it down' : 'Save draft'}</button></div></form>${x.kind === 'event' && x.id ? h`<form class="card form" method="post" action="/office/post/${x.id}/photo" enctype="multipart/form-data"><h2>Photo</h2>${eventPhoto(x) ? h`<img class="evpic" src="${eventPhoto(x)}" alt="">` : h`<p>No photo yet.</p>`}<label>New photo<input type="file" name="file" accept=".jpg,.jpeg,.png,.webp"><small>JPG, PNG or WebP, up to 10 MB. A wide photo looks best.</small></label><label class="tick"><input type="checkbox" name="agreed" value="1"><span>AIPC may use this photo.</span></label><div class="row"><button class="btn" name="do" value="save">Save photo</button>${x.photo ? h`<button class="btn line" name="do" value="remove">Remove photo</button>` : ''}</div></form>` : x.kind === 'event' ? h`<p class="fine">Save the event first. Then you can add a photo.</p>` : ''}` }) };
  app.get('/office/post/:id', async (c, _b, p) => { need(c, 'content'); if (p.id === 'new') return post(c, { kind: (c.req.query as any).kind === 'event' ? 'event' : 'update', title: '', body: '', place: '' }); const x = await c.db.one(`SELECT * FROM posts WHERE id=$1`, [num(p.id)]); if (!x) throw new Oops('Not found.', 404); return post(c, x) });
  app.post('/office/post/:id', async (c, b, p) => {
    const u = need(c, 'content'), id = p.id === 'new' ? 0 : num(p.id), kind = b.kind === 'event' ? 'event' : 'update', v = { id, kind, title: str(b, 'title', 140), body: str(b, 'body', 4000), place: str(b, 'place', 140), at: str(b, 'at', 16), chapter_id: num(b.chapter) || null, label: kind === 'update' && newsLabels.includes(b.label) ? b.label : '', profession: kind === 'event' && professions.includes(b.profession) ? b.profession : '', signup: b.signup === '1', places: Math.min(num(b.places), 100000) };
    const at = kind === 'event' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v.at) ? new Date(v.at + ':00+05:30') : null;
    if (!v.title || !v.body || (kind === 'event' && (!at || isNaN(+at) || !v.place))) return post(c, v, 'Please fill in every part.');
    const a = [v.title, v.body, v.place, at?.toISOString() ?? null, v.chapter_id, b.do === 'publish'];
    let pid = id; const was = id ? await c.db.one(`SELECT * FROM posts WHERE id=$1`, [id]) ?? null : null;
    if (id) await c.db.q(`UPDATE posts SET title=$2,body=$3,place=$4,starts_at=$5,chapter_id=$6,published=$7 WHERE id=$1`, [id, ...a]);
    else pid = (await c.db.one(`INSERT INTO posts(kind,title,body,place,starts_at,chapter_id,published) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [kind, ...a]))!.id;
    await c.db.q(`UPDATE posts SET label=$2,profession=$3 WHERE id=$1`, [pid, v.label, v.profession]);
    if (kind === 'event') await eventSaved(c.db, pid, was, v.signup, v.places);
    if (b.do === 'publish' && b.tell === '1') await c.db.tx(async t => {
      if (!await t.one(`UPDATE posts SET sent_at=now() WHERE id=$1 AND sent_at IS NULL RETURNING id`, [pid])) return;
      for (const x of await t.q(`SELECT email FROM users WHERE news AND closed_at IS NULL AND email IS NOT NULL`)) await sendEmail(t, x.email, v.title, `${v.body}${at ? `\n\n${when(at)}, ${v.place}` : ''}\n\nYou asked for AIPC updates. You can stop them on your messages page.`, '/updates', 'See updates');
    });
    await audit(c.db, u.id, (b.do === 'publish' ? 'published ' : 'saved ') + kind, v.title);
    return back(c, '/office/content', b.do === 'publish' ? 'published' : 'saved');
  });

  app.raw.post('/office/post/:id/photo', async req => {
    const c = (req as any).ctx as C, u = need(c, 'content'), id = num((req.params as any).id), { v, file } = await readForm(req), x = await c.db.one(`SELECT * FROM posts WHERE id=$1 AND kind='event'`, [id]); if (!x) throw new Oops('Not found.', 404);
    let key = '';
    if (v.do !== 'remove') {
      if (!file || v.agreed !== '1') return post(c, x, 'Choose a photo and tick the box to say that AIPC may use it.');
      try { key = await savePhoto(c.db, file) } catch (e) { if (e instanceof Oops) return post(c, x, e.message); throw e }
    }
    await c.db.q(`UPDATE posts SET photo=$2 WHERE id=$1`, [id, key]);
    if (x.photo && !x.photo.startsWith('/static/')) await dropPhoto(c.db, x.photo);
    await audit(c.db, u.id, key ? 'added event photo' : 'removed event photo', x.title);
    return back(c, '/office/post/' + id, 'saved');
  });

  // Roles. A role is separate from membership, and every change is recorded.
  const people = async (c: C, error = '') => {
    const u = need(c, 'people'), rows = await c.db.q(`SELECT g.id,g.role,g.subject,g.user_id,g.suspended_at,g.expires_at,u.name,u.email,c.name chapter FROM grants g JOIN users u ON u.id=g.user_id LEFT JOIN chapters c ON c.id=g.chapter_id WHERE g.ended_at IS NULL ORDER BY g.role,u.name`), ch = await c.db.q(`SELECT id,name FROM chapters ORDER BY id`), log = await c.db.q(`SELECT a.*,u.name FROM audit a LEFT JOIN users u ON u.id=a.actor_id WHERE action LIKE '%role' OR action LIKE 'chapter%' ORDER BY a.id DESC LIMIT 12`);
    return page(c, { title: 'People and roles', area: 'team', error, status: error ? 400 : 200, body: h`<h1>People and roles</h1><p class="lead">Being a member never gives anyone a role. If the person has never signed in, we email an invitation and the role starts when they accept it. <a href="/office/access">See what each role can do</a>.${may(u, 'power') ? '' : ' Only an admin gives the admin, support, office and finance roles.'}</p><form class="card form" method="post"><h2>Give a role</h2><div class="grid two2"><label>Email<input name="email" type="email" multiple required><small>For several people, put a comma between the addresses.</small></label><label>Role<select name="role" required>${options(Object.fromEntries(Object.entries(roleNames).filter(([k]) => may(u, 'power') || !strongRoles.includes(k))), '', 'Choose')}</select></label><label>Chapter (for heads)<select name="chapter">${options(Object.fromEntries(ch.map(k => [k.id, k.name])), '', 'None')}</select></label><label>Subject (for experts)<select name="subject">${options(subjects, '', 'None')}</select></label><label>What you checked (for experts)<input name="credential" maxlength="200" placeholder="Bar council registration seen"></label><label>Role ends (experts, admin, support, office and finance)<input type="date" name="until" value="${dateIn(null, 12)}"></label></div><label>Reason<input name="reason" required maxlength="300" placeholder="Who approved this, and when"></label><button class="btn">Give role</button></form>
${await waitingRoles(c.db, u)}<h2>Current roles</h2><div class="scroll"><table><thead><tr><th>Name</th><th>Role</th><th>For</th><th>Remove</th></tr></thead><tbody>${rows.map(r => h`<tr><td>${may(u, 'accounts') ? h`<a href="/admin/accounts/${r.user_id}">${r.name || r.email}</a>` : r.name || r.email}</td><td>${roleNames[r.role]}${r.suspended_at ? ' (suspended)' : ''}</td><td>${r.chapter ?? subjects[r.subject] ?? 'All'}${r.expires_at ? h`<br><small>Until ${day(r.expires_at)}</small>` : ''}</td><td>${r.user_id === u.id && strongRoles.includes(r.role) ? 'Your own role' : strongRoles.includes(r.role) && !may(u, 'power') ? 'An admin decides' : h`<form class="inline" method="post" action="/office/people/${r.id}/remove"><input name="reason" required maxlength="300" placeholder="Reason" aria-label="Reason for removing ${r.name}"><button class="btn line small">Remove</button></form>`}</td></tr>`)}</tbody></table></div><h2>Recent changes</h2><ul class="lines">${log.map(l => h`<li><span>${l.name ?? 'System'}: ${l.action}, ${l.target}. ${l.reason}</span><time>${when(l.created_at)}</time></li>`)}</ul>${log.length ? '' : h`<p>No changes yet.</p>`}` });
  };
  app.get('/office/people', c => people(c));
  app.post('/office/people', async (c, b) => {
    const u = need(c, 'people'), emails = [...new Set(str(b, 'email', 2000).toLowerCase().split(/[\s,;]+/).filter(Boolean))], wrong: string[] = [];
    let invited = 0, given = 0;
    if (!emails.length || !emails.every(isEmail)) return people(c, 'Check the email address.');
    if (emails.length > 20) return people(c, 'Add 20 people at most at one time.');
    try {
      const g = await checkGive(c.db, u, b);
      for (const email of emails) try {
        if (email === u.email) throw new Oops('You cannot give yourself a role. Ask a colleague.');
        const who = await c.db.one(`SELECT * FROM users WHERE email=$1`, [email]);
        if (!who) { await inviteByEmail(c.db, u, email, g); invited++; continue }
        if (who.paused_at) throw new Oops('This account is paused.');
        await c.db.tx(t => give(t, u, who, g)); given++;
      } catch (e) { if (!(e instanceof Oops) || e.code === 403) throw e; wrong.push(emails.length > 1 ? `${email}: ${e.message}` : e.message) }
    } catch (e) { if (e instanceof Oops && e.code !== 403) return people(c, e.message); throw e }
    if (wrong.length) return people(c, (given + invited ? `Done for ${given + invited} of ${emails.length}. ` : '') + wrong.join(' '));
    return back(c, '/office/people', invited ? 'invited' : 'saved');
  });
  app.post('/office/people/:id/remove', async (c, b, p) => {
    const u = need(c, 'people'), reason = str(b, 'reason', 300); if (!reason) return people(c, 'Write the reason.');
    const g = await c.db.one(`SELECT g.*,u.name FROM grants g JOIN users u ON u.id=g.user_id WHERE g.id=$1 AND ended_at IS NULL`, [num(p.id)]);
    if (!g || (g.user_id === u.id && strongRoles.includes(g.role))) return people(c, 'This role cannot be removed here.');
    if (strongRoles.includes(g.role) && !may(u, 'power')) throw new Oops('Only an admin can remove this role.', 403);
    await c.db.tx(async t => {
      if (strongRoles.includes(g.role)) await t.q(`DELETE FROM sessions WHERE user_id=$1`, [g.user_id]);
      await t.q(`UPDATE grants SET ended_at=now() WHERE id=$1`, [g.id]); await audit(t, u.id, 'removed role', `${roleNames[g.role]} from ${g.name}`, reason);
      // An expert who can no longer answer must not leave questions stuck.
      if (g.role === 'expert') await release(t, g.user_id, u.id, 'The expert no longer has this role', g.subject);
    });
    return back(c, b.from === 'profile' && may(u, 'accounts') ? `/admin/accounts/${g.user_id}?tab=roles` : '/office/people', 'saved');
  });

  app.get('/office/access', c => {
    need(c, 'people');
    const roles = ['admin', 'chairman', 'support', 'office', 'head', 'expert', 'reviewer', 'verifier', 'finance', 'leader'], areas = [...new Set(Object.values(rights).map(r => r[0]))];
    return page(c, { title: 'Who can do what', area: 'team', body: h`<h1>Who can do what</h1><p class="lead">The website checks this list on every page and every button. Nobody can give themselves a role or approve their own work.</p><div class="scroll"><table class="matrix"><thead><tr><th>Action</th>${roles.map(r => h`<th>${roleNames[r]}</th>`)}</tr></thead>${areas.map(a => h`<tbody><tr><th colspan="${roles.length + 1}" scope="colgroup">${a}</th></tr>${Object.values(rights).filter(r => r[0] === a).map(r => h`<tr><td>${r[1]}</td>${roles.map(x => h`<td>${(r[2] as readonly string[]).includes(x) ? h`<b class="yes">Yes</b>` : h`<span class="no">No</span>`}</td>`)}</tr>`)}</tbody>`)}</table></div>
<h2>Kept apart on purpose</h2><ul class="prose"><li>The expert who writes an answer never approves it. The same is true for guides.</li><li>An admin sees where every question is, but opens a private conversation only with a written reason, for one hour. Another admin checks it afterwards.</li><li>Only the verification team opens proof documents. An admin does not.</li><li>One person asks for a refund and another agrees. Finance people never see questions.</li><li>An appeal goes to a different person from the one who decided first.</li></ul>` });
  });

  // Expert approvals: what each person may answer, what was checked, and until when.
  const approvals = async (c: C, error = '') => {
    const u = need(c, 'people'), rows = await c.db.q(`SELECT g.*,u.name,u.email,u.state,u.district,(SELECT count(*)::int FROM questions q WHERE q.expert_id=u.id AND q.status IN('assigned','waiting')) open FROM grants g JOIN users u ON u.id=g.user_id WHERE g.role='expert' AND g.ended_at IS NULL ORDER BY g.suspended_at IS NULL, g.expires_at NULLS FIRST, u.name`);
    return page(c, { title: 'Expert approvals', area: 'team', error, status: error ? 400 : 200, body: h`<h1>Expert approvals</h1><p class="lead">When an approval ends or is suspended, the expert’s open questions go back to the chapter head.</p><p><a class="btn" href="/office/people">Approve a new expert</a></p>${rows.length ? rows.map(g => { const soon = !g.expires_at || +new Date(g.expires_at) < Date.now() + 30 * 864e5; return h`<article class="card"><div class="qrow"><div><h3>${g.name || g.email}: ${subjects[g.subject]}</h3><p>${[g.district, g.state].filter(Boolean).join(', ') || 'Place not given'}. ${g.open} open.</p></div><span class="tag ${g.suspended_at ? 'late' : soon ? 'waiting' : 'solved'}">${g.suspended_at ? 'Suspended' : !g.expires_at ? 'No end date' : soon ? 'Ends soon' : 'Active'}</span></div><p><b>Checked:</b> ${g.credential || 'not recorded'}</p><p><b>Approved until:</b> ${g.expires_at ? day(g.expires_at) : 'not set'}</p>${g.user_id === u.id ? h`<p class="fine">A colleague must change your own approval.</p>` : h`<details><summary>Change this approval</summary><form class="form" method="post" action="/office/experts/${g.id}"><div class="grid two2"><label>What you checked<input name="credential" maxlength="200" value="${g.credential}"></label><label>Approved until<input type="date" name="until" value="${dateIn(g.expires_at, 12)}"></label></div><label>Reason<input name="reason" required maxlength="300"></label><div class="row"><button class="btn" name="do" value="renew">Save approval</button>${g.suspended_at ? h`<button class="btn line" name="do" value="resume">End suspension</button>` : h`<button class="btn danger" name="do" value="suspend">Suspend now</button>`}</div></form></details>`}</article>` }) : h`<div class="empty"><h2>No experts yet</h2></div>`}` });
  };
  app.get('/office/experts', c => approvals(c));
  app.post('/office/experts/:id', async (c, b, p) => {
    const u = need(c, 'people'), reason = str(b, 'reason', 300), credential = str(b, 'credential'), ends = until(str(b, 'until', 10), 3);
    const g = await c.db.one(`SELECT g.*,u.name,u.email FROM grants g JOIN users u ON u.id=g.user_id WHERE g.id=$1 AND role='expert' AND ended_at IS NULL`, [num(p.id)]);
    if (!g) return approvals(c, 'This approval has already ended.');
    if (g.user_id === u.id) return approvals(c, 'A colleague must change your own approval.');
    if (!reason) return approvals(c, 'Write the reason.');
    if (!['renew', 'suspend', 'resume'].includes(b.do)) return approvals(c, 'Choose what to do.');
    if (b.do === 'renew' && (!credential || !ends)) return approvals(c, 'Write what you checked and choose an end date within three years.');
    const what = `${subjects[g.subject]} for ${g.name || g.email}`;
    await c.db.tx(async t => {
      if (b.do === 'renew') await t.q(`UPDATE grants SET credential=$2,expires_at=$3,told_at=NULL WHERE id=$1`, [g.id, credential, ends]);
      else await t.q(`UPDATE grants SET suspended_at=${b.do === 'suspend' ? 'now()' : 'NULL'} WHERE id=$1`, [g.id]);
      await audit(t, u.id, { renew: 'renewed role', suspend: 'suspended role', resume: 'resumed role' }[b.do as 'renew']!, what, reason);
      if (b.do === 'suspend') await release(t, g.user_id, u.id, 'The expert’s approval is suspended', g.subject);
      await sendEmail(t, g.email, { renew: 'Your approval is renewed', suspend: 'Your approval is suspended', resume: 'Your approval is active again' }[b.do as 'renew']!, `Subject: ${subjects[g.subject]}.${b.do === 'renew' ? `\n\nIt now runs until ${day(ends!)}.` : b.do === 'suspend' ? '\n\nYou cannot answer questions in this subject for now. Reply to the office team if you think this is wrong.' : ''}`);
    });
    return back(c, '/office/experts', 'saved');
  });

  app.get('/office/chapters', async c => { need(c, 'chapters'); const ch = await c.db.q(`SELECT c.*, (SELECT string_agg(u.name,', ') FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.chapter_id=c.id AND g.role='head' AND ended_at IS NULL) head FROM chapters c ORDER BY id`); return page(c, { title: 'Chapters', area: 'team', body: h`<h1>Chapters</h1><p class="lead">A chapter gets questions when it is open and has a head. Otherwise the next team gets them.</p><details class="card"><summary>Add a chapter</summary><form class="form" method="post" action="/office/chapters"><div class="grid two2"><label>Name<input name="name" required maxlength="80"></label><label>Level<select name="level" required>${options({ mandal: 'Mandal', district: 'District', subject: 'Subject', state: 'State' }, '', 'Choose')}</select></label><label>State<select name="state" required>${options(states, '', 'Choose')}</select></label><label>District (for a district or mandal chapter)<input name="district" maxlength="60"></label><label>Mandal (for a mandal chapter)<input name="mandal" maxlength="60"></label><label>Subject (for a subject chapter)<select name="subject">${options(subjects, '', 'None')}</select></label></div><label>Description<input name="about" maxlength="300"></label><button class="btn">Add chapter</button><p class="fine">Then give someone the head role under People and roles. Questions arrive only after that.</p></form></details>${ch.map(x => h`<form class="card form" method="post" action="/office/chapters/${x.id}"><div class="qrow"><h3>${x.name}</h3><span class="tag ${x.open && x.head ? 'solved' : 'new'}">${x.open ? x.head ? 'Taking questions' : 'Needs a head' : 'Closed'}</span></div><p>Head: ${x.head ?? 'none'}</p><label>Description<input name="about" value="${x.about}" maxlength="300"></label><label class="tick"><input type="checkbox" name="open" value="1"${x.open ? raw(' checked') : ''}${x.level === 'national' ? raw(' disabled') : ''}><span>Open for questions${x.level === 'national' ? '. The national team always stays open.' : ''}</span></label><button class="btn line">Save</button></form>`)}` }) });
  app.post('/office/chapters', async (c, b) => {
    const u = need(c, 'chapters'), name = str(b, 'name', 80), level = str(b, 'level'), state = str(b, 'state'), district = ['district', 'mandal'].includes(level) ? str(b, 'district', 60) : '', mandal = level === 'mandal' ? str(b, 'mandal', 60) : '', subject = level === 'subject' && subjects[b.subject] ? b.subject : '';
    if (!name || !['mandal', 'district', 'subject', 'state'].includes(level) || !states.includes(state) || (['district', 'mandal'].includes(level) && !district) || (level === 'mandal' && !mandal) || (level === 'subject' && !subject)) throw new Oops('Add a name, a level and a state. A mandal chapter needs its mandal and district, a district chapter needs its district, and a subject chapter needs its subject.');
    if (await c.db.one(`SELECT 1 FROM chapters WHERE level=$1 AND state=$2 AND lower(district)=lower($3) AND subject=$4 AND lower(mandal)=lower($5)`, [level, state, district, subject, mandal])) throw new Oops('There is already a chapter for this place and subject.');
    await c.db.tx(async t => { await t.q(`INSERT INTO chapters(slug,name,level,state,district,subject,about,mandal) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [`${slugify(name)}-${Date.now().toString(36)}`, name, level, state, district, subject, str(b, 'about', 300), mandal]); await audit(t, u.id, 'chapter added', name) });
    return back(c, '/office/chapters', 'saved');
  });
  // Everything important that anyone did. Nobody can change or delete it here.
  app.get('/office/activity', async c => {
    need(c, 'log');
    const q = c.req.query as any, text = str(q, 'q', 80), n = Math.max(1, num(q.page)), l = await c.db.q(`SELECT a.*,u.name FROM audit a LEFT JOIN users u ON u.id=a.actor_id WHERE $1='' OR strpos(lower(a.action||' '||a.target||' '||a.reason||' '||coalesce(u.name,'system')),lower($1))>0 ORDER BY a.id DESC LIMIT 51 OFFSET $2`, [text, (n - 1) * 50]);
    const mail = await c.db.one(`SELECT count(*) FILTER(WHERE status='failed')::int failed, count(*) FILTER(WHERE status IN('queued','sending'))::int waiting FROM emails WHERE created_at>now()-interval '7 days'`), to = (p: number) => `/office/activity?page=${p}${text ? '&q=' + encodeURIComponent(text) : ''}`;
    return page(c, { title: 'Activity log', area: 'team', body: h`<h1>Activity log</h1><p class="lead">Every important action, with who did it and why. It cannot be changed.</p>${mail!.failed ? h`<p class="note bad">${mail!.failed} emails could not be delivered in the last 7 days. Tell the person who runs the website.</p>` : h`<p class="note">Emails in the last 7 days: none failed, ${mail!.waiting} waiting to go.</p>`}
<form class="find" action="/office/activity"><input name="q" value="${text}" maxlength="80" aria-label="Search the log" placeholder="A name, an action or a reference"><button class="btn">Search</button></form>${l.length ? h`<ul class="lines">${l.slice(0, 50).map(x => h`<li><span><b>${x.name ?? 'System'}</b>: ${x.action}, ${x.target}${x.reason ? h`. ${x.reason}` : ''}</span><time>${when(x.created_at)}</time></li>`)}</ul>` : h`<div class="empty"><h2>Nothing in the log yet</h2></div>`}<p>${n > 1 ? h`<a href="${to(n - 1)}">Newer</a> ` : ''}${l.length > 50 ? h`<a href="${to(n + 1)}">Older</a>` : ''}</p>` });
  });
  app.post('/office/chapters/:id', async (c, b, p) => { const u = need(c, 'chapters'); const x = await c.db.one(`UPDATE chapters SET about=$2, open=($3 OR level='national') WHERE id=$1 RETURNING name,open`, [num(p.id), str(b, 'about', 300), b.open === '1']); if (!x) throw new Oops('Chapter not found.', 404); await audit(c.db, u.id, 'chapter changed', `${x.name}: ${x.open ? 'open' : 'closed'}`); return back(c, '/office/chapters', 'saved') });

  app.get('/office/complaints', async c => { need(c, 'complaints'); const l = await c.db.q(`SELECT x.*,u.name handler FROM complaints x LEFT JOIN users u ON u.id=x.handled_by ORDER BY x.status DESC, x.id`); return page(c, { title: 'Complaints', area: 'team', body: h`<h1>Complaints</h1>${l.length ? l.map(x => h`<article class="card form"><div class="qrow"><h3>${x.about}</h3><span class="tag ${x.status === 'open' ? 'late' : 'solved'}">${x.status === 'open' ? 'To answer' : 'Answered'}</span></div><p>${x.ref}, from ${x.name}, ${when(x.created_at)}</p>${prose(x.body)}${x.status === 'open' ? h`<form class="form" method="post" action="/office/complaints/${x.id}"><label>Your reply<textarea name="reply" rows="3" required maxlength="2000"></textarea></label><button class="btn">Send reply and close</button></form>` : h`<p class="note"><b>${x.handler} replied:</b> ${x.reply}</p>`}</article>`) : h`<div class="empty"><h2>No complaints</h2></div>`}` }) });
  app.post('/office/complaints/:id', async (c, b, p) => { const u = need(c, 'complaints'), reply = str(b, 'reply', 2000); if (reply.length < 5) throw new Oops('Write a reply first.'); await c.db.tx(async t => { const x = await t.one(`UPDATE complaints SET status='closed',reply=$2,handled_by=$3 WHERE id=$1 AND status='open' RETURNING *`, [num(p.id), reply, u.id]); if (!x) throw new Oops('Someone has already answered this.', 409); await sendEmail(t, x.email, `Our reply to your complaint (${x.ref})`, `Hello ${x.name},\n\n${reply}`); await audit(t, u.id, 'answered complaint', x.ref) }); return back(c, '/office/complaints', 'sent') });
}

/** Only registered while DEMO is on. */
export function demoPages(app: App) {
  if (!config.demo) return;
  /** The demo people, one clear role each. The first person is the example, the others hold the same role. */
  const cast: [string, [string, string[]][]][] = [
    ['Members and visitors', [['member', ['ravi']], ['visitor', ['asha']]]],
    ['Running AIPC', [['admin', ['nisha']], ['chairman', ['chairman']], ['leader', ['sana']], ['head', ['priya']]]],
    ['Experts and checks', [['expert', ['meera', 'arjun']], ['reviewer', ['farhan']], ['verifier', ['latha', 'imran']]]],
    ['Office and support', [['office', ['kiran']], ['support', ['dev']], ['finance', ['anita']]]],
  ];
  /** What to compare between roles. The answers come from access.ts, so this table is always true. */
  const compare: [string, Right][] = [['Follow the whole organisation', 'overview'], ['Compare states and chapters', 'national'], ['See totals and reports', 'reports'], ['Pass questions to experts', 'inbox'], ['Write answers', 'answer'], ['Check answers', 'review'], ['Check professionals', 'verify'], ['Answer complaints', 'complaints'], ['Change guides and events', 'content'], ['Match payments with the bank', 'money'], ['Ask for or agree to refunds', 'refunds'], ['Give roles', 'people'], ['Change settings', 'settings']];
  app.get('/role-access', async c => {
    const rows = await c.db.kept.q(`SELECT u.id,u.name,u.email,u.profession,u.district,u.state,split_part(u.email,'@',1) k,COALESCE((SELECT json_agg(g) FROM live_grants g WHERE g.user_id=u.id),'[]') grants FROM users u WHERE demo_note<>'' AND closed_at IS NULL`), who = (k: string) => rows.find(r => r.k === k) as User | undefined;
    const cards = await Promise.all(cast.map(async ([group, l]) => ({ group, l: (await Promise.all(l.map(async ([role, names]) => { const u = who(names[0]); return u ? { role, u, f: await facts(c.db.kept, u, role), others: names.slice(1).map(who).filter(x => !!x) as User[] } : null }))).filter(x => !!x) })));
    const tour = [['Ask a question', 'Start on the home page and send a question about your rent or business.'], ['Pass it on', 'Sign in as Priya. Open the question and choose an expert.'], ['Answer it', 'Sign in as Meera or Arjun. Write the answer and send it for review.'], ['Share the work', 'As the lead expert, ask another expert to add a part. Sign in as that person to write it.'], ['Check it', 'Sign in as Farhan. Tick the six checks and approve.'], ['Read it', 'Open the test inbox and follow the private link.'], ['See it all', 'Sign in as Nisha or Dev. Open the control room and follow the same question.'], ['Join', 'Sign in as Asha and apply. Approve it as Latha. Come back as Asha and make a test payment.'], ['Bring in someone new', 'Sign in as Nisha. Open People and roles and give a role to a new email address. Then sign in with that email and accept.'], ['Ask the members', 'Ask a question while signed in as Asha, then choose “Ask members too”. Reply as Ravi.'], ['Look after money', 'Match a payment as Anita and ask for a refund. Agree to it as Nisha.'], ['Give something', 'Sign in as Ravi, open My contributions and offer a guide. Read it as Kiran.'], ['Follow the progress', 'Sign in as the chairman. See every team, person and member on one page.']];
    const enter = (u: User, words: string, cls = '') => h`<form method="post" action="/role-access/as/${u.id}"><button class="btn${cls}">${words}</button></form>`, cols = Object.keys(roleNames).filter(r => cards.some(g => g.l.some(x => x!.role === r)));
    return page(c, { title: 'Role access', body: h`${hero('Role access', 'Choose a role. You see the website exactly as that person does.', h`<a class="btn line" href="/role-access/inbox">Test inbox</a>`)}<div class="wrap sect pf-demo"><p class="fine">People and numbers here are fictional. The chairman’s page shows how that view looks.</p>${cards.map(({ group, l }) => h`<h2>${group}</h2><div class="pf-cast">${l.map(x => { const { role, u, f, others } = x!, r = roles[role]; return h`<article class="pf-role${role === 'chairman' ? ' lead1' : ''}"><header>${face(u)}<div><p class="pf-tag">Role</p><h3>${r.name}</h3><p><span>${u.name}</span>${c.user?.id === u.id ? h` <span class="tag solved">Signed in</span>` : ''}</p></div></header><p>${r.line}</p><ul class="pf-mini">${f.tiles.slice(0, 3).map(([v, k]) => h`<li><b>${v}</b><span>${words(v, k)}</span></li>`)}</ul><h4>Can do</h4><ul class="pf-list">${r.can.slice(0, 5).map(o => h`<li>${o[0]}</li>`)}</ul>${r.can.length > 5 ? h`<p class="fine">And ${r.can.length - 5} more on the profile.</p>` : ''}<footer>${enter(u, 'Open this profile')}${others.map(o => enter(o, `Same role: ${o.name}`, ' line'))}</footer></article>` })}</div>`)}
<h2>Compare the team roles</h2><p class="lead">The website checks this list on every page and every button.</p><div class="scroll" tabindex="0" role="region" aria-label="Compare the team roles"><table class="matrix pf-matrix"><thead><tr><th>Action</th>${cols.map(r => h`<th>${roles[r].name}</th>`)}</tr></thead><tbody>${compare.map(([k, r]) => h`<tr><td>${k}</td>${cols.map(x => h`<td>${(rights[r][2] as readonly string[]).includes(x) ? h`<b class="yes">Yes</b>` : h`<span class="no">–<span class="vh">No</span></span>`}</td>`)}</tr>`)}</tbody></table></div>
<h2>A tour of the site</h2><ol class="steps six">${tour.map(([a, b]) => h`<li><h3>${a}</h3><p>${b}</p></li>`)}</ol><p class="lead">The demo keeps emails in the <a href="/role-access/inbox">test inbox</a>. Nothing is really sent.</p></div>` });
  });
  // Links sent before the page was renamed.
  app.get('/demo', async c => c.reply.redirect('/role-access', 301)); app.get('/demo/inbox', async c => c.reply.redirect('/role-access/inbox', 301));
  app.post('/role-access/as/:id', async (c, _b, p) => { const u = await c.db.one(`SELECT id FROM users WHERE id=$1 AND demo_note<>'' AND closed_at IS NULL`, [num(p.id)]); if (!u) throw new Oops('Person not found.', 404); await signIn(c, u.id); return back(c, '/profile', 'welcome') });
  app.get('/role-access/inbox', async c => { const [l, wa] = await Promise.all([c.db.q(`SELECT * FROM emails ORDER BY id DESC LIMIT 60`), c.db.q(`SELECT a.*,u.name FROM alerts a JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 10`)]); return page(c, { title: 'Test inbox', body: h`${hero('Test inbox', 'Every email the site would send. Nothing really leaves this computer.')}<div class="wrap narrow2">${wa.length ? h`<h2>WhatsApp notices</h2><ul class="lines">${wa.map(x => h`<li><span><b>To ${x.name}</b>: ${x.body}</span><time>${when(x.created_at)}</time></li>`)}</ul><h2>Emails</h2>` : ''}${l.length ? l.map((e, i) => h`<details class="card mail"${i ? '' : raw(' open')}><summary><b>${e.subject}</b><span>To ${/@(demo\.test|example\.com)$/.test(e.to_email) ? e.to_email : e.to_email.replace(/^(.{2}).*(@.*)$/, '$1•••$2')}, ${when(e.created_at)}</span></summary>${prose(e.body)}${e.link ? h`<p><a class="btn" href="${pageOf(e.link)}">${e.link_label}</a></p>` : ''}</details>`) : h`<div class="empty"><h2>No emails yet</h2><p>Ask a question and the first one appears here.</p></div>`}</div>` }) });
}
