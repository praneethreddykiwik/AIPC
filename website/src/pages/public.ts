import { h, raw, prose, sources, day, when, plural, type Raw } from '../html.ts';
import { page, hero, options, back, str, isEmail, num, type App, type C } from '../web.ts';
import { rings, chairPhoto } from '../sections.ts';
import { historyFilm } from '../film.ts';
import { walk } from '../walk.ts';
import { leadersTop, quick, path, who, topics, desk, chairman, people, latest, joining, teamCount } from '../home.ts';
import { indiaMap, mapKey, districts } from '../map.ts';
import { paper, clock } from '../pictures.ts';
import { figures, storyBody, stamps } from '../story.ts';
import { config, subjects, states, professions, languages, rules } from '../config.ts';
import { Oops, soundsUrgent } from '../questions.ts';
import { sitePage, sitePages, wordsOf, rank } from '../site.ts';
import { sendPhoto } from '../media.ts';
import { sendEmail } from '../email.ts';
import { has } from '../auth.ts';
import type { Q, Row } from '../db.ts';

export const official: [string, string, string][] = [
  ['112', 'Emergency', 'Police, fire and ambulance'], ['181', 'Women helpline', 'Help for women facing violence'], ['1930', 'Cyber crime', 'Money lost to online fraud'],
  ['15100', 'Free legal aid', 'National Legal Services Authority'], ['1915', 'Consumer helpline', 'Problems with a shop or company'], ['14470', 'EPFO', 'Provident fund questions'],
];
/** Guides that are due for a fresh check stay out of search until someone checks them. */
export async function searchGuides(db: Q, text: string, subject = '', limit = 20, state = '', language = '') {
  const words = wordsOf(text), rows = await db.q(`SELECT id,slug,title,subject,summary,body,state,language,updated_at FROM guides WHERE published AND review_due>now() AND ($1='' OR subject=$1) AND ($2='' OR state='' OR state=$2) AND ($3='' OR language=$3) ORDER BY updated_at DESC, id`, [subject, state, language]);
  return (words.length ? rank(rows, words, g => [g.title, g.summary, g.body], 2) : rows).slice(0, limit);
}
const guideCard = (g: any) => h`<a class="card link" href="/help/${g.slug}"><small>${subjects[g.subject]}${g.state ? `, ${g.state}` : ''}${g.language !== 'English' ? `, ${g.language}` : ''}</small><h3>${g.title}</h3><p>${g.summary}</p></a>`;
/** A lead's photo, only when they chose to show it. */
const face = (u: any) => u.pic ? h`<img class="face" src="/leaders/${u.id}/photo" alt="" width="84" height="84">` : '';
const phones = () => h`<div class="grid three">${official.map(([n, l, d]) => h`<a class="card link tel" href="tel:${n}"><b>${n}</b><h3>${l}</h3><p>${d}</p></a>`)}</div>`;
const steps = (l: [string, string][]) => h`<ol class="steps">${l.map(([a, b]) => h`<li><h3>${a}</h3><p>${b}</p></li>`)}</ol>`;

const langCode: Record<string, string> = { English: 'en', Telugu: 'te', Hindi: 'hi', Urdu: 'ur' };
export function publicPages(app: App) {
  app.get('/', async c => {
    const [chair, news, all] = await Promise.all([sitePage(c.db.kept, 'chairman'), c.db.kept.q(`SELECT * FROM posts WHERE published AND (kind='update' OR starts_at>now()) ORDER BY kind='update', starts_at, id DESC LIMIT 3`), c.db.kept.q(`SELECT state, open FROM chapters`)]), teams = teamCount(all);
    const { t } = c;
    return page(c, { title: 'AIPC: All India Professionals’ Congress', cls: 'home', scripts: ['walk.js', 'home.js', 'orbit.js', 'pictures.js'], body: h`${walk(t, (c.req.query as any).look === 'side')}${quick(t)}${who(t)}${path(t)}${topics(t)}${desk(t)}
<section class="where"><div class="wrap"><div><p class="kick">${t('Chapters')}</p><h2>${t('Meet professionals near you')}</h2><p>${t('Chapters run meetings and events in their own area. Tap your state to see yours.')}</p>${mapKey(t)}<a class="btn line" href="/chapters">${t('Find my chapter')}</a></div>${indiaMap(t, { states: teams })}</div></section>
${people(t)}${chairman(t, chair)}${latest(t, news)}${joining(t)}` });
  });

  app.get('/help', async c => {
    const q = c.req.query as any, text = str(q, 'q', 200), subject = subjects[q.subject] ? q.subject : '';
    const st = states.includes(q.state) ? q.state : '', lang = languages.includes(q.language) ? q.language : '', keep = `${st ? '&state=' + encodeURIComponent(st) : ''}${lang ? '&language=' + lang : ''}`;
    const found = await searchGuides(c.db.kept, text, subject, 60, st, lang);
    return page(c, { title: 'Get help', body: h`${hero('What do you need help with?', 'Read a guide now, or ask a professional.', h`<form class="find" action="/search"><input name="q" value="${text}" aria-label="Search the site" placeholder="Rent deposit, GST, notice period" maxlength="200"><button class="btn">Search</button></form>`)}
<div class="wrap sect"><nav class="pills" aria-label="Subjects"><a href="/help${keep ? '?' + keep.slice(1) : ''}"${!subject ? raw(' aria-current="true"') : ''}>All</a>${Object.entries(subjects).filter(([k]) => k !== 'other').map(([k, l]) => h`<a href="/help?subject=${k}${keep}"${k === subject ? raw(' aria-current="true"') : ''}>${l}</a>`)}</nav>
<form class="filters" action="/help">${subject ? h`<input type="hidden" name="subject" value="${subject}">` : ''}<label>State<select name="state">${options(states, st, 'All of India')}</select></label><label>Language<select name="language">${options(languages, lang, 'Any language')}</select></label><button class="btn line">Show guides</button></form>
${found.length ? h`<div class="grid three">${found.map(guideCard)}</div>` : h`<div class="empty"><h2>No guide fits that yet</h2><p>Send us your question instead. A professional will answer it.</p></div>`}
<div class="call"><div><h2>Not here? Ask us.</h2><p>It is free. You do not need an account.</p></div><a class="btn" href="/ask">Ask a question</a></div>
<div class="grid two2"><a class="card link" href="/schemes"><h3>Government schemes</h3><p>Find the official website for a loan, a pension, a job or free legal aid.</p></a><a class="card link" href="/professions"><h3>Professions</h3><p>See how lawyers, accountants, workers and others help here.</p></a></div>
<h2 id="official">Official phone numbers</h2><p class="lead">These are run by the government. Use them first if you are in danger or losing money.</p>${phones()}</div>${text || subject ? '' : paper(c.t)}` });
  });
  app.get('/help/:slug', async (c, _b, p) => {
    const g = await c.db.kept.one(`SELECT * FROM guides WHERE slug=$1 AND published`, [p.slug]);
    if (!g) throw new Oops('We could not find this guide.', 404);
    const more = (await searchGuides(c.db.kept, '', g.subject, 4)).filter(x => x.id !== g.id).slice(0, 3);
    const twins = await c.db.kept.q(`SELECT slug,title,language FROM guides WHERE published AND id<>$1 AND (version_of=$1 OR id=$2 OR version_of=$2)`, [g.id, g.version_of]);
    return page(c, { title: g.title, body: h`${hero(g.title, g.summary)}${g.review_due && new Date(g.review_due) > new Date() ? '' : h`<div class="wrap"><p class="note bad">We are due to check this guide again. Please confirm with the official links before you act.</p></div>`}<div class="wrap read"><article class="prose">${g.correction ? h`<div class="note bad"><b>Corrected on ${day(g.corrected_at)}.</b> ${g.correction}</div>` : ''}<p class="fine">For ${g.state || 'all of India'}. Written in ${g.language}.</p>${twins.map(x => h`<p class="note">This guide is also in ${x.language}: <a href="/help/${x.slug}" lang="${langCode[x.language] ?? 'en'}" data-as-written>${x.title}</a></p>`)}${c.lang === 'te' && g.language === 'English' && !twins.some(x => x.language === 'Telugu') ? h`<p class="note">This guide is written in English. A checked Telugu version is not ready yet. You can ask your question in Telugu.</p>` : ''}<div data-as-written lang="${langCode[g.language] ?? 'en'}">${prose(g.body)}</div>${g.sources ? h`<h2>Official sources</h2>${sources(g.sources)}` : ''}<p class="fine">${g.reviewed_at ? h`Checked by ${g.reviewed_by} on ${day(g.reviewed_at)}. Next check by ${day(g.review_due)}. ` : ''}This is general guidance, not a decision on your case.${config.demo ? ' Sample guide for the demo.' : ''}</p></article>
<aside><div class="card"><h2>Still stuck?</h2><p>Tell a professional what is different about your case. It is free.</p><a class="btn" href="/ask">Ask a question</a></div>${more.length ? h`<h2>Read next</h2>${more.map(guideCard)}` : ''}</aside></div>` });
  });

  app.get('/chapters', async c => {
    const q = c.req.query as any, state = states.includes(q.state) ? q.state : '', prof = subjects[q.subject] ? q.subject : '', typed = str(q, 'district', 60), dist = districts(state).find(d => d.toLowerCase() === typed.toLowerCase()) ?? typed, exact = districts(state).includes(dist);
    const all = await c.db.kept.q(`SELECT c.*, (SELECT string_agg(u.name, ', ') FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='head' AND g.chapter_id=c.id AND g.ended_at IS NULL) head FROM chapters c ORDER BY array_position(ARRAY['mandal','district','subject','state','national'],level), name`);
    const hit = all.filter(x => (!state || x.state === state || x.level === 'national') && (!prof || !x.subject || x.subject === prof) && (!dist || !x.district || (exact ? x.district.toLowerCase() === dist.toLowerCase() : x.district.toLowerCase().includes(dist.toLowerCase()))));
    const { t } = c, teams = teamCount(all), local: Record<string, number> = {};
    for (const x of all) if (x.open && x.level === 'district' && x.state === state) local[x.district] = (local[x.district] ?? 0) + 1;
    const mine = Object.keys(local).some(d => d.toLowerCase() === dist.toLowerCase()), stateTeam = all.some(x => x.open && x.level === 'state' && x.state === state);
    const who = !state ? t('Tap your state to see who will read your question.') : exact ? (mine ? t('The chapter here reads your question first.') : stateTeam ? t('No chapter here yet. The state team reads your question.') : t('No local team here yet. The national team reads your question.')) : teams[state] ? t('Local teams here read your question first.') : t('No local team here yet. The national team reads your question.');
    const to = '/ask' + (state ? `?state=${encodeURIComponent(state)}${exact ? `&district=${encodeURIComponent(dist)}` : ''}` : '');
    return page(c, { title: exact ? `Chapters in ${dist}` : state ? `Chapters in ${state}` : 'Chapters', scripts: ['pictures.js'], body: h`<section class="where top0"><div class="wrap"><div class="whead" id="map-head" aria-live="polite"><h1>${exact ? dist : state || t('Find your chapter')}</h1><p>${exact ? h`<b>${state}.</b> ` : ''}${who}</p>${state && !exact ? h`<p class="nudge">${t('Now tap your district.')}</p>` : ''}${mapKey(t, state, stateTeam)}</div>${indiaMap(t, { states: teams, local, state, district: exact ? dist : '' })}
<div class="wact" id="map-act"><p><a class="btn" href="${to}">${t('Ask a question')}</a>${exact ? h` <a class="btn line" data-map href="/chapters?state=${encodeURIComponent(state)}">${t('All districts')}</a>` : ''}${state ? h` <a class="btn line" data-map href="/chapters">${t('All of India')}</a>` : ''}</p>
<form class="filters" action="/chapters"><label>State<select name="state">${options(states, state, 'All states')}</select></label>${state ? h`<label>District<select name="district">${options(dist && !exact ? [dist, ...districts(state)] : districts(state), dist, 'All districts')}</select></label>` : ''}<label>Subject<select name="subject">${options(subjects, prof, 'Any subject')}</select></label><button class="btn line">Find chapters</button></form></div></div></section>
<div class="wrap sect" id="map-teams"><h2>${t('Teams')}</h2><div class="grid three">${hit.map(x => h`<a class="card link" href="/chapters/${x.slug}"><small>${x.open && x.head ? 'Taking questions' : 'Not open yet'}</small><h3>${x.name}</h3><p>${x.about}</p><p><b>Head:</b> ${x.head ? x.head + (config.demo ? ' (demo person)' : '') : '[Name to come]'}</p></a>`)}</div>
<div class="call"><div><h2>No chapter where you live?</h2><p>You can still ask. The state or national team takes your question.</p></div><a class="btn" href="/ask">Ask a question</a></div></div>` });
  });
  app.get('/chapters/:slug', async (c, _b, p) => {
    const x = await c.db.kept.one(`SELECT * FROM chapters WHERE slug=$1`, [p.slug]);
    if (!x) throw new Oops('We could not find this chapter.', 404);
    const [heads, ev, past, n] = await Promise.all([
      c.db.kept.q(`SELECT u.id, u.name, u.show_photo AND u.photo<>'' pic FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='head' AND g.chapter_id=$1 AND g.ended_at IS NULL`, [x.id]),
      c.db.kept.q(`SELECT * FROM posts WHERE kind='event' AND published AND chapter_id=$1 AND starts_at>now() ORDER BY starts_at`, [x.id]),
      c.db.kept.q(`SELECT * FROM posts WHERE kind='event' AND published AND chapter_id=$1 AND starts_at<=now() ORDER BY starts_at DESC LIMIT 6`, [x.id]),
      c.db.kept.one(`SELECT count(*) FILTER(WHERE status IN('answered','solved'))::int done, count(*) FILTER(WHERE status IN('new','assigned','waiting','review'))::int open FROM questions WHERE chapter_id=$1`, [x.id]),
    ]);
    return page(c, { title: x.name + ' chapter', body: h`${hero(`${x.name} ${x.level === 'district' || x.level === 'subject' ? 'chapter' : 'team'}`, x.about, x.open && heads.length ? h`<a class="btn" href="/ask">Ask a question</a>` : '')}<div class="wrap read"><div><h2>Who runs it</h2><div class="grid two2">${heads.length ? heads.map(u => h`<div class="card">${face(u)}<h3>${u.name}</h3><p>${config.demo ? 'Head (demo person)' : 'Head'}</p></div>`) : h`<div class="card"><h3>[Name to come]</h3><p>Questions go to the next team until a head is named.</p></div>`}</div>
<h2>Coming up</h2>${ev.length ? ev.map(eventCard) : h`<p>Nothing planned yet.</p>`}${past.length ? h`<h2>Past events</h2>${past.map(eventCard)}` : ''}</div><aside><div class="card"><h2>Right now</h2><p class="count"><b>${n!.done}</b> answered</p><p class="count"><b>${n!.open}</b> waiting for an answer</p><p class="fine">${config.demo ? 'Demo numbers. ' : ''}No private details are shown.</p></div><div class="card"><h2>Do you work here?</h2><p>Verified members share what they know with people nearby.</p><a href="/join">See who can apply</a></div></aside></div>` });
  });
  app.get('/leaders', async c => {
    const q = c.req.query as any, st = states.includes(q.state) ? q.state : '', lev = ['national', 'state', 'district', 'subject'].includes(q.level) ? q.level : '', sub = subjects[q.subject] ? q.subject : '';
    const [ch, all] = await Promise.all([sitePage(c.db.kept, 'chairman'), c.db.kept.q(`SELECT c.name chapter, c.state, c.subject, c.level, c.slug, u.id, u.name, u.show_photo AND u.photo<>'' pic FROM chapters c LEFT JOIN live_grants g ON g.chapter_id=c.id AND g.role='head' AND g.ended_at IS NULL LEFT JOIN users u ON u.id=g.user_id ORDER BY array_position(ARRAY['national','state','district','subject'],c.level), c.name`)]);
    const rows = all.filter(r => (!st || r.state === st) && (!lev || r.level === lev) && (!sub || r.subject === sub));
    return page(c, { title: 'Leaders', cls: 'leadp', scripts: ['reveal.js'], body: h`${leadersTop(c.t)}<div class="wrap sect"><div class="card wide">${chairPhoto(ch)}<div><h2>${ch.title}</h2><p>${ch.lead}</p>${prose(ch.body, true)}</div></div>
<div class="card wide founder"><img class="ph small" src="/static/walk/tharoor.webp" alt="Shashi Tharoor" width="478" height="474" loading="lazy"><div><small>${c.t('Our founder')}</small><h2>Shashi Tharoor</h2><p>${c.t('Founder chairman, 2017 to 2023')}</p><p>${c.t('A writer and Member of Parliament who served at the United Nations. Shashi Tharoor led AIPC from its start in 2017.')}</p><p class="fine">${c.t('Photo')}: shashitharoor.in</p></div></div>
<h2 id="teams">Teams</h2><form class="filters" action="/leaders"><label>Level<select name="level">${options({ national: 'National', state: 'State', district: 'District', subject: 'Subject' }, lev, 'All levels')}</select></label><label>State<select name="state">${options(states, st, 'All states')}</select></label><label>Subject<select name="subject">${options(subjects, sub, 'Any subject')}</select></label><button class="btn line">Show leaders</button></form>${rows.length ? '' : h`<div class="empty"><h2>No team fits that yet</h2><p>The national team looks after every place without its own team.</p></div>`}<div class="grid three">${rows.map(r => h`<a class="card link" href="/chapters/${r.slug}">${face(r)}<small>${r.chapter}</small><h3>${r.name ?? '[Name to come]'}</h3><p>${r.level === 'national' ? 'National team' : r.level === 'state' ? 'State head' : 'Chapter head'}${r.name && config.demo ? '. Demo person' : ''}</p></a>`)}</div><p class="lead">If a role is empty, the next team looks after that place. Your question still gets answered.</p></div>` });
  });
  const eventCard = (e: any) => h`<article class="card ev"><time datetime="${new Date(e.starts_at).toISOString()}">${when(e.starts_at)}</time><div><h3><a href="/events/${e.id}">${e.title}</a></h3><p>${e.body}</p><p><b>${e.place}</b></p></div></article>`;
  app.get('/updates', async c => {
    const [ev, past, up] = await Promise.all([c.db.kept.q(`SELECT * FROM posts WHERE kind='event' AND published AND starts_at>now() ORDER BY starts_at`), c.db.kept.q(`SELECT * FROM posts WHERE kind='event' AND published AND starts_at<=now() ORDER BY starts_at DESC LIMIT 20`), c.db.kept.q(`SELECT * FROM posts WHERE kind='update' AND published ORDER BY id DESC LIMIT 30`)]);
    return page(c, { title: 'Updates and events', body: h`${hero('Updates and events', 'What is new, and where you can meet us.')}<div class="wrap read"><div><h2>Events</h2>${ev.length ? ev.map(eventCard) : h`<p>Nothing planned yet.</p>`}${past.length ? h`<h2>Past events</h2>${past.map(eventCard)}` : ''}<p><a href="/gallery">See photos and videos</a></p></div><aside><h2>Updates</h2>${up.map(u => h`<article class="card"><small>${u.label ? `${u.label}, ` : ''}${day(u.created_at)}</small><h3>${u.title}</h3>${prose(u.body)}</article>`)}</aside></div>` });
  });
  app.get('/story', c => page(c, { title: 'Our story', cls: 'storyp', scripts: ['film.js'], body: h`${storyBody(c.t)}${historyFilm(c.t)}` }));
  app.get('/about', async c => { const [p, ch] = await Promise.all([sitePage(c.db.kept, 'about'), sitePage(c.db.kept, 'chairman')]); return page(c, { title: 'About AIPC', scripts: ['choose.js', 'pictures.js'], body: h`${hero(p.title, p.lead)}<div class="wrap read"><article class="prose">${prose(p.body, true)}</article><aside><div class="card"><h2>Our chairman</h2><p>${ch.title}</p><a href="/leaders">See all leaders</a></div><div class="card"><h2>Something wrong?</h2><p>Tell us if an answer was wrong, late or not respectful. A different person will look at it.</p><a href="/complaints">Make a complaint</a></div></aside></div>${rings()}${figures(c.t)}` }) });
  app.get('/join', c => page(c, { title: 'Become a verified member', body: h`${hero('Help carry the answers', 'For professionals who want to share what they know and get further guidance.', h`<a class="btn" href="/account/verification">Start applying</a>`)}${clock(c.t)}<div class="wrap sect"><div class="price"><div><b>{fee}</b><span>for two years</span></div><p>You pay only after we approve you. Pay once, or in 2, 4 or 8 parts. The total stays the same.</p></div>
<h2>How to join</h2>${steps([['Tell us your work', 'Choose your profession and place.'], ['Show proof', 'One document is usually enough.'], ['We check it', 'A person reads it and replies.'], ['You pay', 'In one go or in parts.']])}
<h2>What changes when you join</h2><div class="scroll"><table><thead><tr><th>Service</th><th>Everyone</th><th>Verified member</th></tr></thead><tbody><tr><th>Read guides</th><td>Yes</td><td>Yes</td></tr><tr><th>Ask a question</th><td>Yes, free</td><td>Yes, free</td></tr><tr><th>Follow-ups on one question</th><td>${rules.followUpsFree}</td><td>As many as you need</td></tr><tr><th>Place in the queue</th><td>By urgency</td><td>By urgency</td></tr><tr><th>Member discussions</th><td>No</td><td>Yes</td></tr><tr><th>Mentoring</th><td>No</td><td>Yes</td></tr><tr><th>Send evidence on policy topics</th><td>Read only</td><td>Yes</td></tr></tbody></table></div>
<h2>Who can apply</h2><p class="lead">You do not always need a degree. Proven experience counts too.</p><ul class="chips">${professions.map(x => h`<li>${x}</li>`)}</ul><p class="lead">Paying does not make you an expert or give you an office. It does not make you a member of the Congress party. Those are separate.</p></div>` }));

  const form = (c: C, v: Record<string, any> = {}, error = '') => page(c, { title: 'Complaints', status: error ? 400 : 200, error, body: h`${hero('Tell us what went wrong', 'A person who was not involved will look at it.')}<form class="wrap narrow form" method="post"><label>What is it about?<select name="about" required>${options(['A wrong answer', 'A late answer', 'How someone treated me', 'My privacy', 'Verification or membership', 'Something else'], v.about, 'Choose one')}</select></label><label>What happened?<textarea name="body" rows="6" required maxlength="3000">${v.body ?? ''}</textarea></label><label>Your name<input name="name" required maxlength="100" autocomplete="name" value="${v.name ?? c.user?.name ?? ''}"></label><label>Email<input name="email" type="email" required autocomplete="email" value="${v.email ?? c.user?.email ?? ''}"></label><button class="btn">Send complaint</button></form>` });
  app.get('/complaints', c => form(c));
  app.post('/complaints', async (c, b) => {
    const v = { about: str(b, 'about', 60), body: str(b, 'body', 3000), name: str(b, 'name', 100), email: str(b, 'email').toLowerCase() };
    if (!v.about || v.body.length < 10 || !v.name || !isEmail(v.email)) return form(c, v, 'Please fill in every part. Tell us in a sentence or more what happened.');
    const ref = await c.db.tx(async t => {
      const r = (config.demo ? 'C-DEMO-' : 'C-') + String((await t.one(`SELECT nextval('ref_seq') n`))!.n).padStart(4, '0');
      await t.q(`INSERT INTO complaints(ref,name,email,about,body) VALUES($1,$2,$3,$4,$5)`, [r, v.name, v.email, v.about, v.body]);
      await sendEmail(t, v.email, `We received your complaint (${r})`, `Hello ${v.name},\n\nThank you for telling us. A person who was not involved will read it and reply by email.`);
      return r;
    });
    return page(c, { title: 'Complaint sent', body: h`${hero('We have your complaint', `Your reference is ${ref}. We sent it to your email, and we will reply there.`)}` });
  });

  app.get('/contact', async c => { const p = await sitePage(c.db.kept, 'contact'); return page(c, { title: 'Help and contact', body: h`${hero(p.title, p.lead)}<div class="wrap read"><article class="prose">${prose(p.body, true)}</article><aside><div class="card"><h2>Need help with a problem?</h2><p>Ask a professional. It is free.</p><a class="btn" href="/ask">Ask a question</a></div><div class="card"><h2>In danger?</h2><p>Do not wait for a reply from us.</p><a class="btn danger" href="tel:112">Call 112</a><p><a href="/help#official">Other official numbers</a></p></div><div class="card"><h2>Something wrong?</h2><p>A person who was not involved will look at it.</p><a href="/complaints">Make a complaint</a></div></aside></div>` }) });
  for (const slug of ['privacy', 'terms', 'accessibility', 'respect']) app.get('/' + slug, async c => { const p = await sitePage(c.db.kept, slug); return page(c, { title: sitePages[slug].name, body: h`${hero(p.title, p.lead)}<div class="wrap read"><article class="prose">${prose(p.body, true)}${p.created_at ? h`<p class="fine">Changed on ${day(p.created_at)}.</p>` : ''}</article></div>` }) });

  // Photos are public only when they are published, or when a team lead chose to show theirs.
  app.get('/gallery', async c => {
    const rows = await c.db.kept.q(`SELECT * FROM media WHERE published ORDER BY taken_on DESC NULLS LAST, id DESC`), albums = [...new Set(rows.map(m => m.album).filter(Boolean))] as string[], pick = str(c.req.query as any, 'album', 60), album = albums.includes(pick) ? pick : '', social = await sitePage(c.db.kept, 'social');
    const all = rows.filter(m => !album || m.album === album), ph = all.filter(m => m.kind === 'photo'), vi = all.filter(m => m.kind === 'video');
    return page(c, { title: 'Photos and videos', body: h`${hero('Photos and videos', 'What our chapters have been doing.')}<div class="wrap sect">${albums.length ? h`<nav class="pills" aria-label="Albums"><a href="/gallery"${!album ? raw(' aria-current="true"') : ''}>All</a>${albums.map(a => h`<a href="/gallery?album=${encodeURIComponent(a)}"${a === album ? raw(' aria-current="true"') : ''}>${a}</a>`)}</nav>` : ''}<h2>Photos</h2>${ph.length ? h`<div class="shots">${ph.map(m => h`<figure><a href="/photo/${m.id}"><img src="/photo/${m.id}" alt="${m.title}" loading="lazy"></a><figcaption><b>${m.title}</b>${m.caption ? h`<span>${m.caption}</span>` : ''}${m.taken_on ? h`<small>${day(m.taken_on)}</small>` : ''}</figcaption></figure>`)}</div>` : h`<p>No photos yet.</p>`}
<h2>Videos</h2>${vi.length ? h`<div class="shots">${vi.map(m => h`<figure><a class="vid" href="${m.url}" target="_blank" rel="noopener noreferrer">${m.photo ? h`<img src="/photo/${m.id}" alt="" loading="lazy">` : ''}<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="38" fill="#fff"/><path d="M32 24l26 16-26 16z" fill="#C8923F"/></svg><span class="vh">Watch ${m.title}</span></a><figcaption><b>${m.title}</b>${m.caption ? h`<span>${m.caption}</span>` : ''}<small>Opens ${new URL(m.url).hostname.replace(/^www\./, '')}</small></figcaption></figure>`)}</div>` : h`<p>No videos yet.</p>`}<h2>${social.title}</h2><div class="prose"><p>${social.lead}</p>${prose(social.body, true)}</div></div>` });
  });
  app.get('/photo/:id', async (c, _b, p) => { const m = await c.db.kept.one(`SELECT photo,published FROM media WHERE id=$1`, [num(p.id)]); return sendPhoto(c.req, c.reply, c.db, m && (m.published || has(c.user, 'office')) ? m.photo : '') });
  app.get('/chairman/photo', async c => sendPhoto(c.req, c.reply, c.db, (await sitePage(c.db.kept, 'chairman')).photo));
  app.get('/leaders/:id/photo', async (c, _b, p) => sendPhoto(c.req, c.reply, c.db, (await c.db.kept.one(`SELECT photo FROM users u WHERE id=$1 AND show_photo AND EXISTS(SELECT 1 FROM live_grants g WHERE g.user_id=u.id AND g.role='head')`, [num(p.id)]))?.photo));

  app.get('/search', async c => {
    const { t } = c, text = str(c.req.query as any, 'q', 200), words = wordsOf(text), groups: [string, Raw[]][] = [];
    const link = (url: string, title: string, note: string) => h`<a class="card link" href="${url}"><h3>${title}</h3><p>${note}</p></a>`;
    if (words.length) {
      const [chs, heads, chair, posts, media, pages, guides] = await Promise.all([
        c.db.kept.q(`SELECT * FROM chapters`), c.db.kept.q(`SELECT u.name, c.name chapter, c.slug FROM live_grants g JOIN users u ON u.id=g.user_id JOIN chapters c ON c.id=g.chapter_id WHERE g.role='head'`), sitePage(c.db.kept, 'chairman'),
        c.db.kept.q(`SELECT * FROM posts WHERE published`), c.db.kept.q(`SELECT * FROM media WHERE published`), Promise.all(['about', 'contact', 'privacy', 'terms', 'accessibility', 'respect'].map(async (s): Promise<Row> => ({ ...await sitePage(c.db.kept, s), slug: s }))), searchGuides(c.db.kept, text)]);
      const ch = rank(chs, words, x => [x.name, `${x.district} ${x.state} ${subjects[x.subject] ?? ''}`, x.about], 2);
      const pe = rank(heads, words, x => [x.name]);
      const po = rank(posts, words, x => [x.title, x.body, x.place]), me = rank(media, words, x => [x.title, x.caption]);
      const pg = rank(pages, words, x => [x.title, x.lead, x.body]);
      groups.push(['Guides', guides.map(guideCard)], ['Phone numbers', rank(official.map(([n, l, d]) => ({ n, l, d })), words, x => [`${x.n} ${x.l}`, x.d], 2).map(x => h`<a class="card link tel" href="tel:${x.n}"><b>${x.n}</b><h3>${x.l}</h3><p>${x.d}</p></a>`)],
        ['Chapters', ch.map(x => link('/chapters/' + x.slug, x.name, x.about))], ['People', [...rank([chair], words, x => [x.title]).map(x => link('/leaders', x.title, x.lead)), ...pe.map(x => link('/chapters/' + x.slug, x.name, `Head, ${x.chapter}`))]],
        ['Events and updates', po.map(x => link(x.kind === 'event' ? '/events/' + x.id : '/updates', x.title, x.kind === 'event' ? when(x.starts_at) : day(x.created_at)))], ['Photos and videos', me.map(x => link('/gallery', x.title, x.caption))], ['Our story', rank(stamps, words, x => [x.who, x.job, x.what]).map(x => link('/story', x.who, x.what))], ['About this site', pg.map(x => link(sitePages[x.slug].url, sitePages[x.slug].name, x.lead))]);
    }
    const found = groups.filter(g => g[1].length);
    return page(c, { title: 'Search', body: h`${hero(t('Search'), 'Guides, chapters, people, events and photos in one place.', h`<form class="find" action="/search"><input name="q" value="${text}" aria-label="Search the site" placeholder="Rent deposit, Hyderabad, GST" maxlength="200"><button class="btn">${t('Search')}</button></form>`)}<div class="wrap sect">
${soundsUrgent(text) ? h`<div class="note bad urgent" role="alert"><h2>Are you in danger right now?</h2><p>Please call first. <a class="btn" href="tel:112">Call 112</a> <a class="btn line" href="tel:181">Women helpline 181</a></p></div>` : ''}
${found.map(([n, l]) => h`<h2>${n}</h2><div class="grid three">${l.slice(0, 6)}</div>`)}${text && !found.length ? h`<div class="empty"><h2>We found nothing for “${text}”</h2><p>Try fewer words, or ask a professional.</p></div>` : ''}
<div class="call"><div><h2>Not what you need? Ask us.</h2><p>It is free. You do not need an account.</p></div><a class="btn" href="/ask">${t('Ask a question')}</a></div></div>` });
  });
  app.post('/language', (c, b) => { const lang = b.to === 'te' ? 'te' : 'en'; const p = str(b, 'back', 300); c.reply.setCookie('aipc_lang', lang, { path: '/', sameSite: 'lax', httpOnly: true, maxAge: 31536000 }); return back(c, /^\/(?![/\\])[\w\-./]*$/.test(p) ? p : '/') });

  app.get('/api/v1/guides', async c => { const q = c.req.query as any; return (await searchGuides(c.db.kept, str(q, 'q', 300), subjects[q.subject] ? q.subject : '', num(q.limit) || 20)).map(g => ({ slug: g.slug, title: g.title, subject: g.subject, summary: g.summary, updated: g.updated_at })) });
  app.get('/api/v1/chapters', async c => c.db.kept.q(`SELECT slug,name,level,state,district,subject,about,open FROM chapters ORDER BY id`));
}
