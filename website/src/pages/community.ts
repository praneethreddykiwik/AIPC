import { h, raw, prose, when, plural, type Raw } from '../html.ts';
import { icon } from '../home.ts';
import { page, hero, options, back, str, need, num, type App, type C } from '../web.ts';
import { hasIdNumber, isMember, soundsUrgent, Oops } from '../questions.ts';
import { may } from '../access.ts';
import { redact } from '../assist.ts';
import { rank, wordsOf } from '../site.ts';
import { sendEmail } from '../email.ts';
import { postActions } from './members.ts';
import type { User } from '../auth.ts';
import type { T } from '../i18n.ts';
import type { Db, Row } from '../db.ts';

/** The open community. Everyone can read it, and anyone who signs in with an email can write. Members' own discussions stay in members.ts. */
export const rooms: Record<string, string> = { general: 'General discussion', work: 'Jobs and careers', business: 'Business and start-ups', law: 'Law and rights', tax: 'Tax and money', study: 'Education and skills', local: 'Your town and services', ideas: 'Ideas for India' };
/** A drawing for each topic, from the set in home.ts. */
const pics: Record<string, string> = { general: 'ask', work: 'join', business: 'shop', law: 'law', tax: 'finance', study: 'teach', local: 'build', ideas: 'policy' };
const sorts: Record<string, string> = { active: 'Latest activity', fresh: 'Newest', helpful: 'Most helpful', waiting: 'Waiting for a reply' };
/** A post is out of sight when the office hid it, or while several reports wait for the office. */
const seen = (a: string) => `${a}.hidden_at IS NULL AND NOT ${a}.held`;
/** A paid-up verified member, the same rule as isMember. Only they can reply. */
const paid = (id: string) => `EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=${id} AND m.ends_at>now() AND NOT EXISTS(SELECT 1 FROM payments p WHERE p.membership_id=m.id AND p.paid_at IS NULL AND p.due_at<now()))`;
/** What everyone may know about a writer: the name they chose, and the badge only if they switched it on. A reply always shows it, because only members can reply. Never the name or email of the account. */
const writer = `u.handle, EXISTS(SELECT 1 FROM live_grants g WHERE g.user_id=u.id AND g.role IN('office','admin')) staff, ${paid('u.id')} verified, u.badge AND ${paid('u.id')} member, CASE WHEN u.badge THEN u.profession ELSE '' END profession`;
const ups = `(SELECT count(*)::int FROM thanks k WHERE k.talk_id=t.id) up`;

/** Conversations for the list and the home page: verified members first, then the latest. */
export const conversations = (db: Pick<Db, 'q'>, room = '', most = 300, samples = true) => db.q(`SELECT t.id,t.title,t.subject,t.body,t.created_at,t.closed_at,t.author_id,${writer},${ups},r.n,coalesce(r.last,t.created_at) last,r.said,(SELECT json_agg(json_build_object('handle',f.handle)) FROM (SELECT bu.handle FROM talks b JOIN users bu ON bu.id=b.author_id WHERE b.parent_id=t.id AND ${seen('b')} AND bu.handle<>'' GROUP BY bu.handle ORDER BY min(b.id) LIMIT 3) f) folk,(SELECT json_build_object('handle',bu.handle,'body',b.body,'verified',${paid('bu.id')}) FROM talks b JOIN users bu ON bu.id=b.author_id WHERE b.parent_id=t.id AND b.reply_to IS NULL AND b.author_id IS DISTINCT FROM t.author_id AND b.closed_at IS NULL AND ${seen('b')} ORDER BY ${paid('bu.id')} DESC, (SELECT count(*) FROM thanks k WHERE k.talk_id=b.id) DESC, b.id LIMIT 1) best FROM talks t LEFT JOIN users u ON u.id=t.author_id LEFT JOIN LATERAL (SELECT count(*)::int n,max(created_at) last,string_agg(body,' ') said FROM talks r WHERE r.parent_id=t.id AND ${seen('r')}) r ON true WHERE t.open AND t.parent_id IS NULL AND ${seen('t')} AND ($1='' OR t.subject=$1) AND ($3 OR t.title NOT LIKE '[Sample]%') ORDER BY member DESC, coalesce(r.last,t.created_at) DESC, t.id DESC LIMIT $2`, [room, most, samples]);

const nameOf = (x: Row) => x.handle || 'A community member';
export const face = (x: Row) => { const n: string = nameOf(x), c = [...n].reduce((a, ch) => (a * 31 + ch.codePointAt(0)!) % 9973, 7) % 6; return h`<span class="av av${c}" aria-hidden="true" data-as-written>${n.split(/\s+/).slice(0, 2).map(w => [...w][0] ?? '').join('').toUpperCase()}</span>` };
const badge = (x: Row) => x.staff ? h`<span class="bdg team">AIPC office team</span>` : x.member || (x.parent_id && x.verified) ? h`<span class="bdg"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.500l3.200 3.200L13 5" fill="none" stroke="currentColor" stroke-width="2"/></svg>Verified member</span>${x.profession ? h`<span class="job">${x.profession}</span>` : ''}` : '';
const by = (x: Row) => h`<p class="tby">${face(x)}<b${x.handle ? raw(' data-as-written') : ''}>${nameOf(x)}</b>${badge(x)}<time datetime="${new Date(x.created_at).toISOString()}">${when(x.created_at)}</time></p>`;
const arrow = h`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3l5.500 6H10v4H6V9H2.500z" fill="currentColor"/></svg>`;
const bubble = h`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12v8H8l-3.500 3v-3H2z" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/></svg>`;
const cut = (s: string, n: number) => { const l = s.replace(/\s+/g, ' ').trim(); return l.length > n ? l.slice(0, n).replace(/\s+\S*$/, '') + '…' : l };

const chip = (room: string) => { const k = Object.hasOwn(rooms, room) ? room : 'general'; return h`<span class="rm r-${k}">${icon(pics[k])}<span>${rooms[k]}</span></span>` };
/** One conversation in the list, with the reply people found most helpful. The home page leaves that reply out. */
export const row = (x: Row, _i = 0, _l: Row[] = [], full = false) => h`<li class="tk"><div class="tkh">${by(x)}${chip(x.subject)}</div><h3 data-as-written><a href="/community/${x.id}">${x.title}</a></h3><p class="tx" data-as-written>${cut(x.body, 170)}</p>${full && x.best ? h`<div class="best">${face(x.best)}<p><b${x.best.handle ? raw(' data-as-written') : ''}>${nameOf(x.best)}</b>${x.best.verified ? h` <span class="bdg">Verified member</span>` : ''} <span data-as-written>${cut(x.best.body, 120)}</span></p></div>` : ''}<p class="tmeta"><span class="rn">${x.folk?.length ? h`<span class="folk">${x.folk.map(face)}</span>` : bubble}${x.closed_at ? h`<span>Closed</span>` : x.n ? h`<span>${plural(x.n, 'reply', 'replies')}</span>` : h`<span class="first1">Waiting for a reply</span>`}</span><span class="rn">${arrow}<b>${x.up}</b> <span>found this helpful</span></span></p></li>`;

/** The latest conversations on the home page. */
export const communityBand = (t: T, l: Row[], u: User | null) => { const [x, ...more] = l; return h`<section class="commb" aria-labelledby="commb-h"><div class="wrap"><div class="cth"><div><p class="kick">${t('Community')}</p><h2 id="commb-h">${t('Join the conversation')}</h2><p>${t('Share a thought, ask how others managed, or help someone with what you know. Everyone can read, and verified members reply.')}</p></div><div class="row"><a class="btn" href="/community">${t('Open the community')}</a><a class="btn line" href="${u ? '/community/new' : signLink('/community/new')}">${t('Start a conversation')}</a></div></div>
${x ? h`<div class="ctg${more.length ? '' : ' one'}"><article class="ftalk">${by(x)}<h3 data-as-written><a href="/community/${x.id}">${x.title}</a></h3><p class="tx" data-as-written>${cut(x.body, 200)}</p>${x.best ? h`<div class="best">${face(x.best)}<p><b${x.best.handle ? raw(' data-as-written') : ''}>${nameOf(x.best)}</b>${x.best.verified ? h` <span class="bdg">Verified member</span>` : ''} <span data-as-written>${cut(x.best.body, 190)}</span></p></div>` : ''}<p class="tmeta"><span class="rn">${x.folk?.length ? h`<span class="folk">${x.folk.map(face)}</span>` : bubble}<span>${x.n ? plural(x.n, 'reply', 'replies') : 'Waiting for a reply'}</span></span><span class="goto" aria-hidden="true">${t('Read the conversation')} →</span></p></article>${more.length ? h`<ul class="tks">${more.map(row)}</ul>` : ''}</div>` : ''}
<nav class="cts2" aria-label="${t('Topics')}">${Object.entries(rooms).map(([k, n]) => h`<a class="r-${k}" href="/community?room=${k}"><span class="ri">${icon(pics[k])}</span><span>${n}</span></a>`)}</nav></div></section>` };

/** Everything here is public, so contact details and ID numbers never get in. */
function check(body: string, least: number, safe: boolean) {
  if (body.length < least) throw new Oops('Write a little more.');
  if (hasIdNumber(body) || /\[(email|phone|number|PAN) hidden\]/.test(redact(body))) throw new Oops('Please remove phone numbers, emails and ID numbers. Everyone can read this page.');
  if ((body.match(/https?:\/\/|www\./gi) ?? []).length > 2) throw new Oops('Please keep it to two links at most.');
  if (soundsUrgent(body) && !safe) throw new Oops('urgent', 422);
}
const urgent = h`<div class="note bad urgent" role="alert"><b>Are you or someone else in danger?</b><p>Please call <a href="tel:112">112</a> now. Women can also call <a href="tel:181">181</a>. For distress or thoughts of self-harm, call Tele-MANAS on <a href="tel:14416">14416</a>.</p><p>Everyone can read the community, so it is safer to <a href="/ask">ask us privately</a>. If you still wish to post here, tick the box below and send it again.</p></div>`;
const safeBox = h`<label class="ck"><input type="checkbox" name="safe" value="1" required> No one is in danger now, and I understand that everyone can read this</label>`;

const taken = /a\W*i\W*p\W*c|congress|official|admin|moderator|office|support team|chairman|chairperson|president/i;
/** The name others see. It is never taken from the account, so nobody shows their real name by accident. */
async function setName(db: Db, u: User, name: string, show: boolean) {
  if (!/^[\p{L}\p{M}][\p{L}\p{M}\p{N} .’'-]{2,29}$/u.test(name) || /\d{5}/.test(name)) throw new Oops('Choose a name of 3 to 30 letters. It can be a nickname.');
  if (taken.test(name) || await db.one(`SELECT 1 FROM live_grants g JOIN users u ON u.id=g.user_id WHERE lower(u.name)=lower($1) AND u.id<>$2`, [name, u.id])) throw new Oops('This name could be mistaken for the AIPC team. Please choose another.');
  try { await db.q(`UPDATE users SET handle=$2,badge=$3 WHERE id=$1`, [u.id, name, show]) } catch (e: any) { if (e?.code === '23505') throw new Oops('Someone already uses this name. Please choose another.'); throw e }
}
const nameField = (u: User, v = '') => u.handle ? '' : h`<label>Name to show<input name="handle" required minlength="3" maxlength="30" autocomplete="off" value="${v}"><small>Everyone sees this name. A nickname is fine.</small></label>`;
const named = async (c: C, u: User, b: any) => { if (!u.handle) await setName(c.db, u, str(b, 'handle', 40), false) };

const rules = h`<div class="card"><h2>How we talk here</h2><ul class="house rules"><li>Be kind. Disagree with the idea, not the person.</li><li>Leave out phone numbers, addresses and other people’s names.</li><li>Do not sell anything or ask for money.</li><li>Report anything that worries you. Our office team reads every report.</li></ul><p><a href="/respect">Safe and respectful</a></p></div>`;
const privately = h`<div class="card priv"><h2>Is it a private matter?</h2><p>Replies here come from verified members in their own words. AIPC does not check each reply. For guidance that a professional reviews, ask us privately.</p><a class="btn line" href="/ask">Ask a question</a></div>`;
const signLink = (path: string) => '/signin?next=' + encodeURIComponent(path);

export function communityPages(app: App) {
  app.get('/community', async c => {
    const f = c.req.query as any, u = c.user, text = str(f, 'q', 200), room = Object.hasOwn(rooms, String(f.room)) ? String(f.room) : '', sort = Object.hasOwn(sorts, String(f.sort)) ? String(f.sort) : 'active', mine = !!u && f.mine === '1', n = num(f.page) || 1;
    const to = (o: Record<string, string>) => { const q = new URLSearchParams(Object.entries({ room, sort: sort === 'active' ? '' : sort, q: text, mine: mine ? '1' : '', ...o }).filter(x => x[1])).toString(); return '/community' + (q ? '?' + q : '') };
    const all = await conversations(c.db), count = (k: string) => all.filter(x => x.subject === k).length;
    let l = room ? all.filter(x => x.subject === room) : all;
    if (mine) l = l.filter(x => x.author_id === u!.id);
    if (sort === 'waiting') l = l.filter(x => !x.n && !x.closed_at);
    if (sort === 'fresh') l.sort((a, b) => b.id - a.id); else if (sort === 'helpful') l.sort((a, b) => +b.member - +a.member || b.up - a.up || b.id - a.id);
    if (text) l = rank(l, wordsOf(text), x => [x.title, x.body, x.said ?? '']);
    const show = l.slice((n - 1) * 20, n * 20);
    return page(c, { title: 'Community', body: h`${hero('Community', 'Ask and share. Everyone can read, and our verified members reply.', h`<form class="find" action="/community"><input name="q" value="${text}" maxlength="200" aria-label="Search the community" placeholder="Search conversations"><button class="btn">Search</button></form>`)}
<div class="wrap"><a class="starter" href="${u ? '/community/new' + (room ? '?room=' + room : '') : signLink('/community/new')}">${face(u?.handle ? u : { handle: '+' })}<span>What would you like to discuss?</span><b class="btn">Start a conversation</b></a></div>
<div class="wrap comm3"><nav class="rooms" aria-label="Topics"><a href="${to({ room: '' })}"${room ? '' : raw(' aria-current="true"')}><span class="ri">${icon('leaders')}</span><span>All topics</span><small>${all.length}</small></a>${Object.entries(rooms).map(([k, t]) => h`<a class="r-${k}" href="${to({ room: k })}"${k === room ? raw(' aria-current="true"') : ''}><span class="ri">${icon(pics[k])}</span><span>${t}</span><small>${count(k)}</small></a>`)}</nav><div>
<div class="tbar"><h2>${mine ? 'My conversations' : room ? rooms[room] : 'Conversations'}</h2><nav aria-label="Order">${Object.entries(sorts).map(([k, t]) => h`<a href="${to({ sort: k === 'active' ? '' : k })}"${k === sort ? raw(' aria-current="true"') : ''}>${t}</a>`)}</nav></div>
${show.length ? h`<ul class="tks">${show.map(x => row(x, 0, [], true))}</ul>` : h`<div class="empty"><h3>${text ? 'Nothing found' : 'No conversations here yet'}</h3><p>Yours can be the first. Someone may be wondering the same thing.</p></div>`}
<p class="tpage">${n > 1 ? h`<a class="btn line" href="${to({ page: String(n - 1) })}">Previous page</a>` : ''} ${l.length > n * 20 ? h`<a class="btn line" href="${to({ page: String(n + 1) })}">Next page</a>` : ''}</p></div>
<aside>${u ? h`<div class="card youc"><h2>You in the community</h2>${u.handle ? h`<p class="meis">${face(u)}<span><small>Others see you as</small><b data-as-written>${u.handle}</b></span></p>` : h`<p>You choose the name others see when you first post.</p>`}<ul class="house plain">${mine ? h`<li><a href="/community">All conversations</a></li>` : h`<li><a href="/community?mine=1">My conversations</a></li>`}<li><a href="/community/name">${u.handle ? 'Change my name here' : 'Choose my name'}</a></li>${may(u, 'moderate') ? h`<li><a href="/office/talks">Discussion desk</a></li>` : ''}</ul></div>` : h`<div class="card"><h2>Take part</h2><p>Sign in with your email to start a conversation. Verified members can also reply. Your email is never shown.</p><a class="btn" href="${signLink('/community')}">Sign in</a></div>`}${rules}${privately}</aside></div>` });
  });

  const compose = (c: C, u: User, v: Record<string, string> = {}, error = '') => page(c, { title: 'Start a conversation', error: error === 'urgent' ? '' : error, status: error ? 400 : 200, body: h`${hero('Start a conversation', 'Write as you would speak to a helpful neighbour.')}<div class="wrap read"><div><p><a href="/community">Back to the community</a></p>${error === 'urgent' ? urgent : ''}<form class="card form" method="post"><label>Topic<select name="room" required>${options(rooms, v.room, 'Choose')}</select></label><label>Title<input name="title" required minlength="8" maxlength="140" value="${v.title}" placeholder="How did you prepare for your first job interview?"></label><label>Your message<textarea name="body" rows="8" required minlength="20" maxlength="4000">${v.body}</textarea></label>${nameField(u, v.handle)}${error === 'urgent' ? safeBox : ''}<p class="fine">Everyone can read this, including people who are not signed in. Please leave out phone numbers, addresses and other people’s names.</p><button class="btn">Post</button></form></div><aside>${rules}${privately}</aside></div>` });
  app.get('/community/new', c => { const r = String((c.req.query as any).room); return compose(c, need(c), { room: Object.hasOwn(rooms, r) ? r : '' }) });
  app.post('/community/new', async (c, b) => {
    const u = need(c), v = { room: str(b, 'room', 20), title: str(b, 'title', 140).replace(/\s+/g, ' '), body: str(b, 'body', 4000), handle: str(b, 'handle', 40) };
    try {
      if (!Object.hasOwn(rooms, v.room)) throw new Oops('Choose a topic.');
      if (/^\s*\[sample\]/i.test(v.title)) throw new Oops('Please choose another title.');
      check(v.title, 8, b.safe === '1'); check(v.body, 20, b.safe === '1');
      const same = await c.db.one(`SELECT id FROM talks WHERE author_id=$1 AND open AND title=$2 AND body=$3 AND created_at>now()-interval '10 minutes'`, [u.id, v.title, v.body]); if (same) return back(c, '/community/' + same.id);
      if ((await c.db.one(`SELECT count(*)::int n FROM talks WHERE author_id=$1 AND open AND parent_id IS NULL AND created_at>now()-interval '1 day'`, [u.id]))!.n >= 5) throw new Oops('You can start five conversations a day. Please come back tomorrow, or reply to one that is open.');
      await named(c, u, b);
    } catch (e) { if (e instanceof Oops) return compose(c, u, v, e.message); throw e }
    const t = await c.db.one(`INSERT INTO talks(title,subject,author_id,body,open) VALUES($1,$2,$3,$4,true) RETURNING id`, [v.title, v.room, u.id, v.body]);
    return back(c, '/community/' + t!.id, 'posted');
  });

  const nameForm = async (c: C, u: User, v: string, on: boolean, error = '') => page(c, { title: 'Your name in the community', error, status: error ? 400 : 200, body: h`${hero('Your name in the community', 'You decide what others see.')}<div class="wrap narrow2"><form class="card form" method="post"><label>Name to show<input name="handle" required minlength="3" maxlength="30" autocomplete="off" value="${v}"><small>Everyone sees this name. A nickname is fine.</small></label>${await isMember(c.db, u.email) ? h`<label class="ck"><input type="checkbox" name="badge" value="1"${on ? raw(' checked') : ''}> Show that I am a verified member, and my profession</label>` : ''}<p class="fine">The new name also appears on what you have already written. Your email and account name are never shown.</p><button class="btn">Save</button></form><p><a href="/community">Back to the community</a></p></div>` });
  app.get('/community/name', c => { const u = need(c); return nameForm(c, u, u.handle, u.badge) });
  app.post('/community/name', async (c, b) => {
    const u = need(c), v = str(b, 'handle', 40);
    try { await setName(c.db, u, v, b.badge === '1' && await isMember(c.db, u.email)) } catch (e) { if (e instanceof Oops) return nameForm(c, u, v, b.badge === '1', e.message); throw e }
    return back(c, '/community', 'saved');
  });

  const topic = async (c: C, id: number, error = '', typed = '', at = 0, handle = '') => {
    const u = c.user, mod = !!u && may(u, 'moderate'), me = u?.id ?? 0;
    const l = await c.db.q(`SELECT t.*,${writer},${ups},EXISTS(SELECT 1 FROM thanks k WHERE k.talk_id=t.id AND k.user_id=$2) liked,EXISTS(SELECT 1 FROM flags f WHERE f.talk_id=t.id AND f.user_id=$2) flagged FROM talks t LEFT JOIN users u ON u.id=t.author_id WHERE t.open AND (t.id=$1 OR t.parent_id=$1) ORDER BY t.id`, [id, me]), top = l.find(x => x.id === id);
    const gone = (x: Row) => (x.hidden_at || x.held) && x.author_id !== me && !mod;
    if (!top || top.parent_id || gone(top)) throw new Oops('We could not find this conversation.', 404);
    const known = new Map(l.map(x => [x.id, x])), kids = new Map<number, Row[]>();
    for (const x of l) if (x.id !== id) { const p = known.has(x.reply_to) ? x.reply_to : id; kids.set(p, [...(kids.get(p) ?? []), x]) }
    const under = (x: number) => (kids.get(x) ?? []).sort((a, b) => +!!b.verified - +!!a.verified || b.up - a.up || a.id - b.id), can = !!u && await isMember(c.db, u.email), shut = !!top.closed_at || !!top.hidden_at || top.held, urg = error === 'urgent', here = '/community/' + id;
    const say = (to: number, label: string) => h`<form class="form say2" method="post"><input type="hidden" name="to" value="${to}">${urg && at === to ? urgent : ''}<label>${label}<textarea name="body" rows="3" required maxlength="4000">${at === to ? typed : ''}</textarea></label>${nameField(u!, at === to ? handle : '')}${urg && at === to ? safeBox : ''}<p class="fine">Your reply shows that you are a verified member.</p><button class="btn small">Reply</button></form>`;
    const acts = (x: Row): Raw | string => {
      if (x.hidden_at || x.held) return h`<div class="note bad"><b>${x.hidden_at ? 'Hidden by the office team:' : 'Out of sight for now.'}</b> ${x.hidden_at ? x.hidden_why : 'Several people reported this. The office team will read it and decide.'}${x.hidden_at && x.author_id === me ? x.appeal_by ? h`<p>A second person looked at your appeal and agreed to keep it hidden${x.appeal_note ? `: ${x.appeal_note}` : ''}.</p>` : x.appealed_at ? h`<p>A different person is looking at your appeal.</p>` : h`<form class="form" method="post" action="${here}/appeal"><input type="hidden" name="post" value="${x.id}"><label>Do you think this was wrong? Tell us why<textarea name="why" rows="2" required maxlength="600"></textarea></label><button class="btn line small">Appeal</button></form>` : ''}</div>`;
      const count = h`<b>${x.up}</b>`, up = !u ? h`<a class="up" href="${signLink(here)}">${arrow}<span>Helpful</span> ${count}</a>` : x.author_id === me ? h`<span class="up still">${arrow}<span>Helpful</span> ${count}</span>` : h`<form method="post" action="${here}/helpful"><input type="hidden" name="post" value="${x.id}"><button class="up" aria-pressed="${x.liked ? 'true' : 'false'}">${arrow}<span>Helpful</span> ${count}</button></form>`;
      return h`<div class="tact">${up}${x.id === id || shut || !can ? '' : h`<details${at === x.id ? raw(' open') : ''}><summary>Reply</summary>${say(x.id, 'Your reply')}</details>`}${!u ? '' : x.author_id === me ? h`<details><summary>Delete</summary><form method="post" action="${here}/delete"><input type="hidden" name="post" value="${x.id}"><p>This cannot be undone. Replies from others stay.</p><button class="btn line small">Yes, delete it</button></form></details>` : x.flagged ? h`<span class="fine">You reported this</span>` : h`<details><summary>Report</summary><form class="form" method="post" action="${here}/report"><input type="hidden" name="post" value="${x.id}"><label>What is wrong?<input name="why" required minlength="5" maxlength="300"></label><button class="btn line small">Send report</button></form></details>`}</div>`;
    };
    const branch = (p: number, deep: number): Raw => h`<ol class="${deep ? 'kids' : 'tree'}">${under(p).map(x => { const k = under(x.id), part = h`${k.length ? h`<details class="fold" open><summary>${plural(k.length, 'reply', 'replies')}</summary>${branch(x.id, deep + 1)}</details>` : ''}`; return h`<li id="p${x.id}">${gone(x) ? h`<p class="gone">${x.held && !x.hidden_at ? 'This reply is out of sight while the office team reads it.' : 'The office team hid this reply.'}</p>` : h`<article class="rp${x.author_id && x.author_id === top.author_id ? ' op' : ''}">${by(x)}${deep > 3 && known.get(p)?.handle ? h`<p class="fine">To <span data-as-written>${known.get(p)!.handle}</span></p>` : ''}<div class="tbody" data-as-written>${prose(x.body)}</div>${acts(x)}</article>`}${part}</li>` })}</ol>`;
    const n = l.filter(x => x.id !== id && !x.hidden_at && !x.held).length;
    return page(c, { title: top.title, error: urg ? '' : error, status: error ? 400 : 200, body: h`<div class="wrap read comm talk"><div data-hint="${here}/status" data-status="${l.length}"><p><a href="/community">Back to the community</a></p><article class="card first">${by(top)}<h1 data-as-written>${top.title}</h1><p class="tmeta"><a class="rml" href="/community?room=${top.subject}">${chip(top.subject)}</a></p><div class="tbody" data-as-written>${prose(top.body)}</div>${acts(top)}</article>
${shut ? h`<p class="note">This conversation is closed for new replies.</p>` : can ? h`<div class="card addr">${say(id, 'Add your reply')}</div>` : h`<div class="card addr"><p><b>Verified members reply here</b></p><p>Everyone can read and start a conversation. Only verified members can reply, so each answer comes from a professional we have checked.</p><p class="row">${u ? '' : h`<a class="btn" href="${signLink(here)}">Sign in to reply</a>`}<a class="btn${u ? '' : ' line'}" href="/join">Become a member</a></p></div>`}
<h2>${plural(n, 'reply', 'replies')}</h2><p class="newer" role="status" hidden><a class="btn line small" href="${here}">New replies. Show them</a></p>${kids.size ? branch(id, 0) : h`<div class="empty"><h3>No replies yet</h3><p>A few kind words or one practical step can help.</p></div>`}</div><aside>${privately}${rules}</aside></div>` });
  };
  app.get('/community/:id/status', async (c, _b, p) => { c.reply.header('Cache-Control', 'no-store'); return { status: String((await c.db.one(`SELECT count(*)::int n FROM talks WHERE open AND (id=$1 OR parent_id=$1)`, [num(p.id)]))!.n) } });
  app.get('/community/:id', (c, _b, p) => topic(c, num(p.id)));
  app.post('/community/:id', async (c, b, p) => {
    const u = need(c), id = num(p.id), body = str(b, 'body', 4000), to = num(b.to) || id;
    if (!await isMember(c.db, u.email)) throw new Oops('Only verified members can reply in the community.', 403);
    try {
      check(body, 2, b.safe === '1');
      const same = await c.db.one(`SELECT id FROM talks WHERE author_id=$1 AND parent_id=$2 AND body=$3 AND created_at>now()-interval '10 minutes'`, [u.id, id, body]); if (same) return back(c, `/community/${id}#p${same.id}`);
      if ((await c.db.one(`SELECT count(*)::int n FROM talks WHERE author_id=$1 AND open AND parent_id IS NOT NULL AND created_at>now()-interval '1 hour'`, [u.id]))!.n >= 30) throw new Oops('You have replied many times in this hour. Please take a short break and come back.');
      await named(c, u, b);
    } catch (e) { if (e instanceof Oops) return topic(c, id, e.message, body, to, str(b, 'handle', 40)); throw e }
    const made = await c.db.tx(async t => {
      const top = await t.one(`SELECT title FROM talks t WHERE id=$1 AND open AND parent_id IS NULL AND closed_at IS NULL AND ${seen('t')} FOR UPDATE`, [id]);
      if (!top) throw new Oops('This conversation is closed for new replies.', 409);
      // The reply must answer something people can still read in this same conversation.
      const target = await t.one(`SELECT t.id,t.author_id,u.email,EXISTS(SELECT 1 FROM talks r WHERE (r.reply_to=t.id OR (t.id=$2 AND r.parent_id=t.id AND r.reply_to IS NULL)) AND r.author_id<>t.author_id AND r.created_at>now()-interval '1 hour') told FROM talks t LEFT JOIN users u ON u.id=t.author_id WHERE t.id=$1 AND (t.id=$2 OR t.parent_id=$2) AND ${seen('t')}`, [to, id]);
      if (!target) throw new Oops('The message you are replying to is gone.', 409);
      const r = await t.one(`INSERT INTO talks(parent_id,reply_to,author_id,body,open) VALUES($1,$2,$3,$4,true) RETURNING id`, [id, to === id ? null : to, u.id, body]);
      // One email an hour at most for each message, so a lively conversation does not fill an inbox.
      if (target.author_id !== u.id && target.email && !target.told) await sendEmail(t, target.email, 'Someone replied to you in the community', `Conversation: ${top.title}`, '/community/' + id, 'Read the reply');
      return r!.id;
    });
    return back(c, `/community/${id}#p${made}`);
  });
  app.post('/community/:id/helpful', async (c, b, p) => {
    const u = need(c), id = num(p.id), x = await c.db.one(`SELECT id FROM talks t WHERE id=$1 AND open AND (id=$2 OR parent_id=$2) AND author_id IS DISTINCT FROM $3 AND ${seen('t')}`, [num(b.post), id, u.id]);
    if (!x) throw new Oops('You cannot mark this message.', 409);
    if (!await c.db.one(`DELETE FROM thanks WHERE talk_id=$1 AND user_id=$2 RETURNING talk_id`, [x.id, u.id])) await c.db.q(`INSERT INTO thanks(talk_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING`, [x.id, u.id]);
    return back(c, `/community/${id}${x.id === id ? '' : '#p' + x.id}`);
  });
  postActions(app, '/community', true, c => need(c), topic);
}
