import { h, raw, day, when, plural, rupees } from '../html.ts';
import { page, options, back, str, need, num, type App, type C } from '../web.ts';
import { roleNames, rules, states, subjects } from '../config.ts';
import * as Qn from '../questions.ts';
import { may } from '../access.ts';
import { editable, loadSettings, pauses, type Setting } from '../settings.ts';
import { facts, history, late } from './team.ts';
import { audit } from './office.ts';
import { membership } from '../membership.ts';
import type { Q, Row } from '../db.ts';

const { Oops } = Qn;
const open = `status IN('new','assigned','waiting','review')`, overdue = `status IN('new','assigned','review') AND due_at<now()`;
/** How long ago, in one short phrase. */
const ago = (d: any) => { const m = Math.max(0, Math.round((Date.now() - +new Date(d)) / 6e4)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${plural(Math.round(m / 60), 'hour')} ago` : `${plural(Math.round(m / 1440), 'day')} ago` };
const hidden = (e: string) => e.replace(/^(.).*?(@.*)$/, '$1•••$2');
/** What happened, in words. The words people wrote are never shown here. */
const said: Record<string, string> = {
  question: 'A visitor asked a question', reply: 'The visitor replied to the expert', followup: 'The visitor asked for more help', help: 'The visitor asked the support team for help',
  answer: 'A checked answer was sent', clarify: 'The expert asked the visitor for a detail', cannot: 'AIPC wrote why it cannot help', support: 'The support team wrote to the visitor',
};
const did: Record<string, string> = { received: 'Arrived', delegated: 'Passed on', acknowledged: 'Seen by the head', moved: 'Moved', returned_to_head: 'Returned by the expert', sent_back: 'Sent back by the reviewer', reminded: 'Late reminder', escalated: 'Moved up a level', corrected: 'Answer called back', approved: 'Approved by the reviewer', review: 'Sent for review', solved: 'Solved', reopened: 'Open again', closed: 'Closed', nudged: 'Reminder', note: 'Note', support_wrote: 'Support', grouped: 'Grouped', ungrouped: 'Ungrouped', reopened_by_support: 'Reopened', invited: 'Another expert asked', part: 'Part added', part_no: 'Part declined' };
/** These repeat another line, or are only for the visitor. */
const skip = ['with_expert', 'moved_public', 'correcting'];

export function adminPages(app: App) {
  app.get('/admin', async c => {
    const u = need(c, 'threads'), all = may(u, 'settings');
    const [n, days, feed, holds] = await Promise.all([
      c.db.one(`SELECT (SELECT count(*)::int FROM questions WHERE ${open}) open, (SELECT count(*)::int FROM questions WHERE ${overdue}) late, (SELECT count(*)::int FROM questions WHERE help_at IS NOT NULL) help, (SELECT count(*)::int FROM questions WHERE urgent AND ${open}) urgent,
        (SELECT count(*)::int FROM questions WHERE status='new') fresh, (SELECT count(*)::int FROM questions WHERE status='review') review, (SELECT count(*)::int FROM complaints WHERE status='open') complaints, (SELECT count(*)::int FROM applications WHERE status='sent') applied,
        (SELECT count(*)::int FROM emails WHERE status='failed' AND created_at>now()-interval '7 days') failed, (SELECT count(*)::int FROM guides WHERE waiting IS NOT NULL AND waiting_note='') guides, (SELECT count(*)::int FROM offers WHERE status='sent') offers, (SELECT count(DISTINCT f.talk_id)::int FROM flags f WHERE closed_at IS NULL) flags, (SELECT count(*)::int FROM talks WHERE appealed_at IS NOT NULL AND appeal_by IS NULL) appeals,
        (SELECT count(*)::int FROM openings WHERE checked_at IS NULL) openings, (SELECT count(DISTINCT user_id)::int FROM sessions WHERE created_at>now()-interval '1 day') people, (SELECT count(*)::int FROM users WHERE closed_at IS NULL) accounts, (SELECT count(*)::int FROM memberships WHERE ends_at>now()) members`),
      c.db.q(`SELECT d::date d, (SELECT count(*)::int FROM questions WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date=d::date) came, (SELECT count(DISTINCT question_id)::int FROM messages WHERE kind='answer' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date=d::date) gone FROM generate_series((now() AT TIME ZONE 'Asia/Kolkata')::date-13, (now() AT TIME ZONE 'Asia/Kolkata')::date, interval '1 day') d ORDER BY 1`),
      recent(c.db, may(u, 'log')), pauses(c.db),
    ]);
    const x = n!, act: [number, string, string, string, boolean][] = [
      [x.help, 'asked for support', '/admin/threads?show=help', 'People waiting for a reply from the support team', true], [x.late, 'late', '/admin/threads?show=late', 'Past the time limit', true], [x.urgent, 'may be urgent', '/admin/threads?show=urgent', 'Words in the question suggest danger', true],
      [x.complaints, 'complaints', '/office/complaints', 'Waiting for a reply', may(u, 'complaints')], [x.applied, 'applications', '/admin/work#desk', 'Waiting for the verification team', true], [x.guides + x.offers, 'guides and offers', x.guides || !x.offers ? '/office/content' : '/office/offers', 'Guides to approve, and offers from members', may(u, 'content')],
      [x.flags + x.appeals, 'posts to check', '/office/talks', 'Reported by members, or appealed', may(u, 'moderate')], [x.failed, 'emails failed', '/admin/mail?tab=failed', 'In the last 7 days', true], [x.openings, 'openings to check', '/admin/openings', 'Private questions someone opened', may(u, 'openings')],
    ];
    const now = act.filter(a => a[4]), top = Math.max(1, ...days.flatMap(d => [d.came, d.gone]));
    return page(c, { title: 'Control room', area: 'team', scripts: ['admin.js'], body: h`<h1>Control room</h1><div data-fresh><p class="lead">${x.open} open ${x.open === 1 ? 'question' : 'questions'}: ${x.fresh} new, ${x.review} in review. Updated ${when(new Date())}.</p>
${holds.length ? h`<p class="note bad"><b>${plural(holds.length, 'pause')} in place.</b> ${holds.map(p => `${subjects[p.subject] ?? 'All subjects'} in ${p.state || 'all of India'}`).join('. ')}. ${all ? h`<a href="/admin/settings#pauses">Change</a>` : ''}</p>` : ''}
<h2>Needs someone now</h2><div class="acts9">${now.map(([k, l, to, d]) => h`<a class="card link act${k ? ' hot' : ''}" href="${to}"><b>${k}</b><h3>${l}</h3><p>${d}</p></a>`)}</div>
<div class="split even"><section><h2>Last 14 days</h2><figure class="card days"><div class="cols" role="img" aria-label="${days.reduce((s, d) => s + d.came, 0)} questions received and ${days.reduce((s, d) => s + d.gone, 0)} answered in 14 days">${days.map(d => h`<div title="${day(d.d)}: ${d.came} received, ${d.gone} answered"><i style="height:${d.came / top * 100}%"></i><i class="g" style="height:${d.gone / top * 100}%"></i><span>${new Date(d.d).getDate()}</span></div>`)}</div><figcaption><i></i>Received <i class="g"></i>Answered</figcaption></figure>
<div class="nums small"><div><b>${x.accounts}</b>accounts</div><div><b>${x.members}</b>members</div><div><b>${x.people}</b>signed in today</div></div></section>
<section><h2>What is happening</h2><ul class="lines feed">${feed.map(f => h`<li><span>${f.ref ? h`<a href="/admin/threads/${f.ref}">${f.ref}</a> ` : ''}${f.words}${f.who ? h` <small>${f.who}</small>` : ''}</span><time>${ago(f.at)}</time></li>`)}</ul></section></div></div>` });
  });
  /** One list from three records: messages, steps on questions, and the activity log. */
  async function recent(db: Q, log: boolean) {
    const l = await db.q(`SELECT * FROM (
      (SELECT 'm' src, m.kind, '' note, '' extra, q.ref, NULL who, m.created_at at FROM messages m JOIN questions q ON q.id=m.question_id ORDER BY m.id DESC LIMIT 25) UNION ALL
      (SELECT 'e', e.type, e.note, '', q.ref, u.name, e.created_at FROM events e JOIN questions q ON q.id=e.question_id LEFT JOIN users u ON u.id=e.actor_id WHERE NOT e.type=ANY($2::text[]) ORDER BY e.id DESC LIMIT 25) UNION ALL
      (SELECT 'a', a.action, a.target, a.reason, NULL, u.name, a.created_at FROM audit a LEFT JOIN users u ON u.id=a.actor_id WHERE $1 ORDER BY a.id DESC LIMIT 25)) x ORDER BY at DESC LIMIT 22`, [log, [...skip, 'received', 'approved', 'support_wrote', 'note']]);
    return l.map(f => ({ ref: f.ref, at: f.at, who: f.who, words: f.src === 'm' ? said[f.kind] ?? 'A message' : f.src === 'e' ? did[f.kind] ?? f.kind : `${f.kind[0].toUpperCase()}${f.kind.slice(1)}: ${f.note}` }));
  }

  // ---------- Every question, wherever it is ----------
  const shows: Record<string, [string, string]> = { open: ['Open', open], late: ['Late', overdue], help: ['Asked for support', 'help_at IS NOT NULL'], urgent: ['May be urgent', `urgent AND ${open}`], back: ['Came back', `follow_ups>0 AND ${open}`], done: ['Finished', `status IN('answered','solved','closed')`], all: ['All', 'true'] };
  app.get('/admin/threads', async c => {
    need(c, 'threads');
    const f = c.req.query as any, show = Object.hasOwn(shows, f.show) ? f.show : 'open', st = Qn.teamStatus[f.status] ? f.status : '', team = num(f.team), sub = subjects[f.subject] ? f.subject : '', text = str(f, 'q', 200), n = Math.max(1, num(f.page));
    const sql = (k: string) => shows[k][1].replace(/\b(status|due_at|help_at|urgent|follow_ups)\b/g, 'q.$1');
    const [l, ch, k] = await Promise.all([
      c.db.q(`SELECT q.id,q.ref,q.subject,q.state,q.district,q.status,q.urgent,q.due_at,q.created_at,q.updated_at,q.help_at,q.follow_ups,q.bundle_id,c.name chapter,u.name expert,(SELECT count(*)::int FROM messages m WHERE m.question_id=q.id) n FROM questions q JOIN chapters c ON c.id=q.chapter_id LEFT JOIN users u ON u.id=q.expert_id
        WHERE ${text ? 'true' : sql(show)} AND ($1='' OR q.status=$1) AND ($2=0 OR q.chapter_id=$2) AND ($3='' OR q.subject=$3) AND ($4='' OR upper(q.ref) LIKE '%'||upper($5)||'%' OR lower(q.email)=lower($4) OR u.name ILIKE '%'||$5||'%') ORDER BY q.help_at NULLS LAST, (${sql('late')}) DESC, q.urgent DESC, q.updated_at DESC LIMIT 41 OFFSET $6`, [st, team, sub, text, text.replace(/[\\%_]/g, '\\$&'), (n - 1) * 40]),
      c.db.q(`SELECT id,name FROM chapters ORDER BY id`),
      c.db.one(`SELECT ${Object.entries(shows).map(([key, [, w]]) => `count(*) FILTER(WHERE ${w})::int "${key}"`).join(',')} FROM questions`),
    ]);
    const keep = (o: Record<string, any>) => '/admin/threads?' + new URLSearchParams(Object.entries({ show, status: st, team: team || '', subject: sub, ...o }).filter(x => x[1]).map(([a, b]) => [a, String(b)])).toString();
    return page(c, { title: 'Message threads', area: 'team', body: h`<h1>Message threads</h1><p class="lead">Every question and where it is now. What people wrote stays closed until you open one thread and say why.</p>
<form class="find" action="/admin/threads"><input name="q" value="${text}" maxlength="200" aria-label="Find a thread" placeholder="Reference, the visitor’s full email, or an expert’s name"><button class="btn">Find</button></form>
${text ? h`<p><a href="/admin/threads">Show all threads again</a></p>` : h`<nav class="pills" aria-label="Show">${Object.entries(shows).map(([a, [b]]) => h`<a href="${keep({ show: a })}"${a === show ? raw(' aria-current="true"') : ''}>${b} <b>${k![a]}</b></a>`)}</nav>
<form class="filters" action="/admin/threads"><input type="hidden" name="show" value="${show}"><label>Step<select name="status">${options(Qn.teamStatus, st, 'Any step')}</select></label><label>Team<select name="team">${options(Object.fromEntries(ch.map(x => [x.id, x.name])), String(team || ''), 'All teams')}</select></label><label>Subject<select name="subject">${options(subjects, sub, 'Any subject')}</select></label><button class="btn line">Filter</button></form>`}
${l.length ? l.slice(0, 40).map(q => h`<a class="card link qrow" href="/admin/threads/${q.ref}"><div><h3>${q.ref}: ${subjects[q.subject]}</h3><p>${q.district}, ${q.state}. ${q.chapter} team.${q.expert ? ` With ${q.expert.replace(/\.$/, '')}.` : ''} ${plural(q.n, 'message')}. Changed ${ago(q.updated_at)}.</p></div><span>${q.help_at ? h`<span class="tag late">Wants support</span> ` : ''}${q.urgent ? h`<span class="tag late">May be urgent</span> ` : ''}${late(q) ? h`<span class="tag late">Late</span> ` : ''}${q.bundle_id ? h`<span class="tag">Grouped</span> ` : ''}<span class="tag ${q.status}">${Qn.teamStatus[q.status]}</span></span></a>`) : h`<div class="empty"><h2>No threads here</h2><p>${text ? 'Check the reference, or type the full email address.' : 'Try another filter.'}</p></div>`}<p>${n > 1 ? h`<a href="${keep({ page: n - 1, q: text })}">Newer</a> ` : ''}${l.length > 40 ? h`<a href="${keep({ page: n + 1, q: text })}">Older</a>` : ''}</p>` });
  });

  const view = async (c: C, ref: string, error = '') => {
    const u = need(c, 'threads'), q = await Qn.find(c.db, ref);
    if (!q) throw new Oops('We could not find this question.', 404);
    const [mine, steps, msgs, teams, ex, seen] = await Promise.all([
      Qn.openedNow(c.db, u, q), c.db.q(`SELECT e.type,e.note,e.created_at,u.name FROM events e LEFT JOIN users u ON u.id=e.actor_id WHERE question_id=$1 AND NOT type=ANY($2::text[]) ORDER BY e.id`, [q.id, skip]),
      c.db.q(`SELECT kind,length(body) size,created_at FROM messages WHERE question_id=$1 ORDER BY id`, [q.id]), c.db.q(`SELECT c.id,c.name FROM chapters c WHERE open AND id<>$1 AND EXISTS(SELECT 1 FROM live_grants g WHERE g.role='head' AND g.chapter_id=c.id) ORDER BY id`, [q.chapter_id]),
      Qn.experts(c.db, q.subject), c.db.q(`SELECT o.reason,o.created_at,u.name FROM openings o JOIN users u ON u.id=o.user_id WHERE question_id=$1 ORDER BY o.id DESC LIMIT 10`, [q.id]),
    ]);
    const own = q.email === u.email, go = `/admin/threads/${q.ref}`, fits = ex.filter(e => e.fits || q.subject === 'other'), notes = steps.filter(s => s.type === 'note');
    const line = [...steps.filter(s => s.type !== 'note').map(s => ({ at: s.created_at, b: did[s.type] ?? s.type, t: s.note, who: s.name })), ...msgs.map(m => ({ at: m.created_at, b: said[m.kind] ?? 'A message', t: `${m.size} letters`, who: null }))].sort((a, b) => +new Date(a.at) - +new Date(b.at));
    const holder = { new: `Waiting for the head of the ${q.chapter} team`, assigned: `Waiting for ${String(q.expert ?? 'an expert').replace(/\.$/, '')}`, waiting: 'Waiting for the visitor to reply', review: 'Waiting for a second reviewer', answered: 'The visitor has the answer', solved: 'The visitor says it is solved', closed: 'Nobody needs to act' }[q.status as 'new'];
    const form = (name: string, title: string, b: any, button: string, cls = '') => h`<details class="card"><summary>${title}</summary><form class="form" method="post" action="${go}/${name}">${b}<button class="btn ${cls}">${button}</button></form></details>`;
    return page(c, { title: q.ref, area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/admin/threads">Back to all threads</a></p><h1>${q.ref}</h1><p><span class="tag ${q.status}">${Qn.teamStatus[q.status]}</span> ${q.urgent ? h`<span class="tag late">May be urgent</span> ` : ''}${holder}.</p>
${q.help_at ? h`<p class="note bad"><b>The visitor asked the support team for help ${ago(q.help_at)}.</b> Open the thread to read it, then reply below.</p>` : ''}
<div class="split"><div>${facts(q)}
${own ? h`<p class="note">This is your own question. Read it in <a href="/questions/${q.ref}">your account</a>. A colleague must handle it.</p>` : mine ? h`<div class="note good"><b>Open to you until ${when(mine.ends_at)}.</b> Your reason: ${mine.reason}</div><dl class="facts card"><div><dt>Name</dt><dd>${q.name}</dd></div><div><dt>Email</dt><dd>${q.email || 'Account closed'}</dd></div><div><dt>Phone</dt><dd>${q.phone || 'None'}</dd></div></dl><h2>${q.title}</h2>${history(await Qn.thread(c.db, q.id), true)}`
      : h`<form class="card form lockd" method="post" action="${go}/open"><h2>The conversation is closed</h2><p>${plural(msgs.length, 'private message')}. You can open this one thread for an hour. We record your name and reason, and an admin checks them.</p><label>Why do you need to read it?<input name="reason" required minlength="10" maxlength="300" placeholder="The visitor called and said the answer is missing"></label><button class="btn">Open for one hour</button></form>`}
<h2>Timeline</h2><ol class="tl">${line.map(s => h`<li><b>${s.b}</b><span>${s.t.replace('your answer', 'the answer')}${s.who ? ` (${s.who})` : ''}</span><time>${when(s.at)}</time></li>`)}</ol>
${seen.length ? h`<details class="card"><summary>Who opened this conversation (${seen.length})</summary><ul class="lines">${seen.map(s => h`<li><span><b>${s.name}</b>: ${s.reason}</span><time>${when(s.created_at)}</time></li>`)}</ul></details>` : ''}</div>
<div>${own ? '' : h`<form class="card form" method="post" action="${go}/write"><h2>Write to the visitor</h2><label class="vh" for="sw">Message</label><textarea id="sw" name="body" rows="4" required maxlength="2000" placeholder="Tell them what is happening, or how to use the site"></textarea><p class="fine">About progress and the website only. Advice on the problem comes from an expert and is checked by a second person.</p><button class="btn">Send message</button></form>
<form class="card form" method="post" action="${go}/note"><h2>Team notes</h2>${notes.length ? h`<ul class="lines">${notes.map(s => h`<li><span><b>${s.name}</b>: ${s.note}</span><time>${when(s.created_at)}</time></li>`)}</ul>` : ''}<label>Add a note<textarea name="body" rows="2" required maxlength="600"></textarea><small>The visitor never sees it. The chapter head does.</small></label><button class="btn line">Save note</button></form>
${['new', 'assigned', 'review'].includes(q.status) ? h`<form class="card" method="post" action="${go}/nudge"><h2>Remind ${holder.replace('Waiting for ', '')}</h2><p>We send one email. You can do this once an hour.</p><button class="btn line">Send a reminder</button></form>` : ''}
${['new', 'assigned'].includes(q.status) ? h`${form('assign', q.status === 'new' ? 'Give it to an expert' : 'Change the expert', h`<label>Expert<select name="expert" required><option value="">Choose</option>${fits.map(e => h`<option value="${e.id}"${e.available && e.open < rules.mostOpen && e.id !== q.expert_id ? '' : raw(' disabled')}>${e.name}: ${e.id === q.expert_id ? 'Has it now' : !e.available ? 'Away' : e.open >= rules.mostOpen ? 'Full' : `${e.open} open`}</option>`)}</select></label><label>Note for the expert (optional)<textarea name="note" rows="2" maxlength="600"></textarea></label>`, 'Pass it on')}${form('move', 'Move it to another team', h`<label>Team<select name="chapter" required>${options(Object.fromEntries(teams.map(x => [x.id, x.name])), '', 'Choose')}</select></label><label>Reason<input name="why" required maxlength="300"></label>`, 'Move')}` : ''}
${['new', 'assigned', 'waiting', 'review'].includes(q.status) ? form('close', 'Close this question', h`<label>What the visitor will read<textarea name="body" rows="4" required maxlength="2000" placeholder="Say why, and give the official office or phone number"></textarea></label>`, 'Send and close', 'danger') : ''}${q.status === 'closed' ? form('reopen', 'Open it again', h`<label>Reason<input name="why" required maxlength="300"></label>`, 'Open again') : ''}`}</div></div>` });
  };
  app.get('/admin/threads/:ref', (c, _b, p) => view(c, p.ref));
  const act = (name: string, ok: string, fn: (c: C, q: Row, b: any) => Promise<unknown>) => app.post(`/admin/threads/:ref/${name}`, async (c, b, p) => {
    need(c, name === 'open' ? 'open' : 'threads');
    const q = await Qn.find(c.db, p.ref); if (!q) throw new Oops('We could not find this question.', 404);
    try { await fn(c, q, b) } catch (e) { if (e instanceof Oops && e.code !== 403) return view(c, p.ref, e.message); throw e }
    return back(c, '/admin/threads/' + q.ref, ok);
  });
  act('open', 'opened', (c, q, b) => Qn.openThread(c.db, c.user!, q, str(b, 'reason', 300)));
  act('write', 'sent', (c, q, b) => Qn.supportWrite(c.db, c.user!, q, str(b, 'body', 2000)));
  act('note', 'saved', (c, q, b) => Qn.supportNote(c.db, c.user!, q, str(b, 'body', 600)));
  act('nudge', 'sent', (c, q) => Qn.nudge(c.db, c.user!, q));
  act('assign', 'delegated', (c, q, b) => Qn.delegate(c.db, c.user!, q, num(b.expert), str(b, 'note', 600)));
  act('move', 'done', (c, q, b) => Qn.moveChapter(c.db, c.user!, q, num(b.chapter), str(b, 'why', 300)));
  act('close', 'done', (c, q, b) => Qn.closeForSupport(c.db, c.user!, q, str(b, 'body', 2000)));
  act('reopen', 'done', (c, q, b) => Qn.reopen(c.db, c.user!, q, str(b, 'why', 300)));

  // ---------- Who has how much to do ----------
  app.get('/admin/work', async c => {
    need(c, 'threads');
    const [t, e, r, d] = await Promise.all([
      c.db.q(`SELECT c.name, c.open, (SELECT string_agg(u.name,', ') FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='head' AND g.chapter_id=c.id) head, c.id, count(q.id) FILTER(WHERE q.status='new')::int fresh, count(q.id) FILTER(WHERE q.status IN('assigned','waiting'))::int busy, count(q.id) FILTER(WHERE q.status='review')::int review, count(q.id) FILTER(WHERE q.status IN('new','assigned','review') AND q.due_at<now())::int late, min(q.created_at) FILTER(WHERE q.status='new') oldest FROM chapters c LEFT JOIN questions q ON q.chapter_id=c.id GROUP BY c.id ORDER BY late DESC, fresh DESC, c.id`),
      c.db.q(`SELECT u.id,u.name,u.available, string_agg(DISTINCT g.subject, ',') subjects, (SELECT count(*)::int FROM questions q WHERE q.expert_id=u.id AND q.status IN('assigned','waiting')) open, (SELECT count(*)::int FROM questions q WHERE q.expert_id=u.id AND q.status='assigned' AND q.due_at<now()) late, (SELECT count(*)::int FROM answers a WHERE a.author_id=u.id AND a.status='approved' AND a.updated_at>now()-interval '30 days') done FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='expert' GROUP BY u.id ORDER BY open DESC, u.name`),
      c.db.q(`SELECT u.name, (SELECT count(*)::int FROM answers a WHERE a.reviewer_id=u.id AND a.updated_at>now()-interval '30 days') done FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='reviewer' GROUP BY u.id ORDER BY u.name`),
      c.db.one(`SELECT count(*) FILTER(WHERE status='sent')::int waiting, count(*) FILTER(WHERE status='sent' AND appeal_of IS NOT NULL)::int appeals, min(created_at) FILTER(WHERE status='sent') oldest, count(*) FILTER(WHERE decided_at>now()-interval '30 days')::int done FROM applications`),
    ]);
    return page(c, { title: 'Team workload', area: 'team', body: h`<h1>Team workload</h1><p class="lead">Who has room, and where questions are waiting. An expert can hold ${rules.mostOpen} open questions.</p>
<h2>Teams</h2><div class="scroll"><table><thead><tr><th>Team</th><th>Head</th><th>New</th><th>With experts</th><th>In review</th><th>Late</th><th>Oldest new</th></tr></thead><tbody>${t.map(x => h`<tr><td><a href="/admin/threads?team=${x.id}">${x.name}</a>${x.open ? '' : ' (closed)'}</td><td>${x.head ?? h`<span class="tag late">No head</span>`}</td><td>${x.fresh}</td><td>${x.busy}</td><td>${x.review}</td><td>${x.late ? h`<b class="red">${x.late}</b>` : 0}</td><td>${x.oldest ? ago(x.oldest) : '–'}</td></tr>`)}</tbody></table></div>
<h2>Experts</h2><ul class="bars">${e.map(x => h`<li><span><b>${x.name}</b>${x.available ? '' : ' (away)'}<br><small>${x.subjects.split(',').map((s: string) => subjects[s] ?? s).join(', ')}. ${x.done} approved in 30 days.${x.late ? h` <b class="red">${x.late} late.</b>` : ''}</small></span><i style="--w:${Math.min(100, Math.round(x.open / rules.mostOpen * 100))}%"></i><b>${x.open}</b></li>`)}</ul>${e.length ? '' : h`<p>No approved experts yet.</p>`}
<h2>Second reviewers</h2><ul class="lines">${r.map(x => h`<li><span>${x.name}</span><span>${x.done} checked in 30 days</span></li>`)}</ul>
<h2 id="desk">Verification desk</h2><p>${plural(d!.waiting, 'application')} waiting${d!.appeals ? `, ${plural(d!.appeals, 'appeal')} among them` : ''}. ${d!.oldest ? `The oldest came ${ago(d!.oldest)}. ` : ''}${d!.done} decided in 30 days. Only the verification team opens proof documents.</p>` });
  });

  // ---------- Accounts ----------
  app.get('/admin/accounts', async c => {
    need(c, 'accounts'); const f = c.req.query as any, text = str(f, 'q', 200), team = f.show === 'team', stopped = f.show === 'paused';
    const l = text.length >= 3 || team || stopped ? await c.db.q(`SELECT u.id,u.name,u.email,u.district,u.state,u.paused_at,u.created_at,(SELECT string_agg(DISTINCT g.role,',') FROM live_grants g WHERE g.user_id=u.id) roles FROM users u WHERE closed_at IS NULL AND ${team ? `EXISTS(SELECT 1 FROM live_grants g WHERE g.user_id=u.id)` : stopped ? 'paused_at IS NOT NULL' : `(u.name ILIKE '%'||$1||'%' OR u.email ILIKE '%'||$1||'%' OR (length($1)>=10 AND u.phone LIKE '%'||$1||'%'))`} ORDER BY u.name LIMIT 50`, team || stopped ? [] : [text.replace(/[\\%_]/g, '\\$&')]) : [];
    return page(c, { title: 'Accounts', area: 'team', body: h`<h1>Accounts</h1><p class="lead">Find a person to help them sign in, or to see where they are stuck.</p><form class="find" action="/admin/accounts"><input name="q" value="${text}" minlength="3" maxlength="200" aria-label="Find an account" placeholder="Name, email or phone"><button class="btn">Find</button></form><nav class="pills" aria-label="Show"><a href="/admin/accounts?show=team"${team ? raw(' aria-current="true"') : ''}>AIPC team</a><a href="/admin/accounts?show=paused"${stopped ? raw(' aria-current="true"') : ''}>Paused</a></nav>
${l.map(x => h`<a class="card link qrow" href="/admin/accounts/${x.id}"><div><h3>${x.name || 'No name yet'}</h3><p>${hidden(x.email)}. ${[x.district, x.state].filter(Boolean).join(', ') || 'Place not given'}. Since ${day(x.created_at)}.</p></div><span>${x.paused_at ? h`<span class="tag late">Paused</span> ` : ''}${(x.roles ?? '').split(',').filter(Boolean).map((r: string) => h`<span class="tag">${roleNames[r]}</span> `)}</span></a>`)}${!l.length && (text || team || stopped) ? h`<div class="empty"><h2>Nobody found</h2><p>${text && text.length < 3 ? 'Type at least three letters.' : 'Check the spelling. A person gets an account when they first sign in.'}</p></div>` : ''}` });
  });
  const account = async (c: C, id: number, error = '') => {
    const u = need(c, 'accounts'), x = await c.db.one(`SELECT id,name,email,phone,state,district,profession,created_at,paused_at,closed_at,totp<>'' AS second,(SELECT count(*)::int FROM sessions s WHERE s.user_id=users.id AND expires_at>now()) sessions,(SELECT max(created_at) FROM sessions s WHERE s.user_id=users.id) seen,(SELECT count(*)::int FROM emails e WHERE e.to_email=users.email AND status='failed') failed FROM users WHERE id=$1 AND closed_at IS NULL`, [id]);
    if (!x) throw new Oops('Account not found.', 404);
    const [roles, qs, a, m, log] = await Promise.all([
      c.db.q(`SELECT g.role,g.subject,g.expires_at,g.suspended_at,c.name chapter FROM grants g LEFT JOIN chapters c ON c.id=g.chapter_id WHERE user_id=$1 AND ended_at IS NULL ORDER BY g.id`, [id]), c.db.q(`SELECT ref,subject,status,created_at FROM questions WHERE email=$1 ORDER BY id DESC LIMIT 20`, [x.email]),
      c.db.one(`SELECT ref,status,created_at FROM applications WHERE user_id=$1 ORDER BY id DESC LIMIT 1`, [id]), membership(c.db, id), c.db.q(`SELECT a.action,a.target,a.reason,a.created_at,u.name FROM audit a LEFT JOIN users u ON u.id=a.actor_id WHERE a.target=$1 ORDER BY a.id DESC LIMIT 10`, ['account ' + id]),
    ]);
    const stop = may(u, 'stop') && x.id !== u.id, go = `/admin/accounts/${id}`;
    return page(c, { title: x.name || 'Account', area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/admin/accounts">Back to accounts</a></p><h1>${x.name || 'No name yet'}</h1>${x.paused_at ? h`<p class="note bad"><b>Paused since ${day(x.paused_at)}.</b> This person cannot sign in. They can still ask for help and read their answers through the private links we email.</p>` : ''}
<div class="split"><div><dl class="facts card"><div><dt>Email</dt><dd>${x.email}</dd></div><div><dt>Phone</dt><dd>${x.phone || 'Not given'}</dd></div><div><dt>Place</dt><dd>${[x.district, x.state].filter(Boolean).join(', ') || 'Not given'}</dd></div><div><dt>Profession</dt><dd>${x.profession || 'Not given'}</dd></div><div><dt>Signed in on</dt><dd>${plural(x.sessions, 'device')}</dd></div><div><dt>Last sign-in</dt><dd>${x.seen ? when(x.seen) : 'Not lately'}</dd></div><div><dt>Second step</dt><dd>${x.second ? 'On' : 'Off'}</dd></div><div><dt>Membership</dt><dd>${m ? { active: 'Active', ended: 'Ended', 'payment due': 'Payment due' }[m.status as 'active'] : 'Not a member'}</dd></div><div><dt>Application</dt><dd>${a ? `${a.ref}: ${({ sent: 'being checked', more: 'needs more proof', approved: 'approved', rejected: 'not approved' } as any)[a.status]}` : 'None'}</dd></div></dl>
${x.failed ? h`<p class="note bad">${plural(x.failed, 'email')} to this person failed. <a href="/admin/mail?tab=failed">See emails</a></p>` : ''}
<h2>Roles</h2>${roles.length ? h`<ul class="lines">${roles.map(r => h`<li><span><b>${roleNames[r.role]}</b>${r.chapter ? `, ${r.chapter}` : r.subject ? `, ${subjects[r.subject]}` : ''}${r.suspended_at ? ' (suspended)' : ''}</span><span>${r.expires_at ? `Until ${day(r.expires_at)}` : 'No end date'}</span></li>`)}</ul>` : h`<p>None. This is an ordinary account.</p>`}${may(u, 'people') ? h`<p><a href="/office/people">Give or remove a role</a></p>` : ''}
<h2>Questions</h2>${qs.length ? h`<ul class="lines">${qs.map(q => h`<li><span><a href="/admin/threads/${q.ref}">${q.ref}</a>, ${subjects[q.subject]}</span><span class="tag ${q.status}">${Qn.teamStatus[q.status]}</span></li>`)}</ul>` : h`<p>None yet.</p>`}</div>
<div>${stop ? h`<form class="card form" method="post" action="${go}/out"><h2>Sign out everywhere</h2><p>For a lost phone or a shared computer. They can sign in again with a new code.</p><label>Reason<input name="reason" required maxlength="300"></label><button class="btn line">Sign out everywhere</button></form>
${x.second ? h`<form class="card form" method="post" action="${go}/second"><h2>Turn off the second step</h2><p>Only when they lost their phone, and you are sure who you are talking to.</p><label>How did you check who they are?<input name="reason" required maxlength="300"></label><button class="btn line">Turn it off</button></form>` : ''}
<form class="card form" method="post" action="${go}/${x.paused_at ? 'resume' : 'pause'}"><h2>${x.paused_at ? 'End the pause' : 'Pause this account'}</h2><p>${x.paused_at ? 'They can sign in again, and their roles come back.' : 'It signs them out and stops new sign-ins and roles. Nothing is deleted.'}</p><label>Reason<input name="reason" required maxlength="300"></label><button class="btn ${x.paused_at ? '' : 'danger'}">${x.paused_at ? 'End the pause' : 'Pause account'}</button></form>` : h`<div class="card"><h2>${x.id === u.id ? 'This is you' : 'Changes'}</h2><p>${x.id === u.id ? 'Another admin must change your account.' : 'Only an admin can sign a person out or pause an account.'}</p></div>`}
${log.length ? h`<div class="card"><h2>What we changed</h2><ul class="lines">${log.map(l => h`<li><span><b>${l.name}</b>: ${l.action}. ${l.reason}</span><time>${when(l.created_at)}</time></li>`)}</ul></div>` : ''}</div></div>` });
  };
  app.get('/admin/accounts/:id', (c, _b, p) => account(c, num(p.id)));
  const change = (name: string, words: string, sql: string) => app.post(`/admin/accounts/:id/${name}`, async (c, b, p) => {
    const u = need(c, 'stop'), id = num(p.id), reason = str(b, 'reason', 300);
    if (id === u.id) return account(c, id, 'Another admin must change your account.');
    if (reason.length < 5) return account(c, id, 'Write the reason.');
    await c.db.tx(async t => {
      // Roles stopped by the pause carry its exact time, so roles stopped for another reason stay stopped.
      if (name === 'resume') await t.q(`UPDATE grants SET suspended_at=NULL WHERE user_id=$1 AND ended_at IS NULL AND suspended_at=(SELECT paused_at FROM users WHERE id=$1)`, [id]);
      if (!await t.one(sql, [id])) throw new Oops('Account not found.', 404);
      if (name !== 'resume') await t.q(`DELETE FROM sessions WHERE user_id=$1`, [id]);
      // Questions must not wait for someone who cannot sign in.
      if (name === 'pause') { await t.q(`UPDATE grants SET suspended_at=now() WHERE user_id=$1 AND ended_at IS NULL AND suspended_at IS NULL`, [id]); await Qn.release(t, id, u.id, 'The expert’s account is paused') }
      await audit(t, u.id, words, 'account ' + id, reason);
    });
    return back(c, '/admin/accounts/' + id, 'done');
  });
  change('out', 'signed out everywhere', `SELECT id FROM users WHERE id=$1 AND closed_at IS NULL`);
  change('second', 'turned off the second step', `UPDATE users SET totp='', totp_step=0 WHERE id=$1 AND closed_at IS NULL RETURNING id`);
  change('pause', 'paused account', `UPDATE users SET paused_at=now() WHERE id=$1 AND closed_at IS NULL AND paused_at IS NULL RETURNING id`);
  change('resume', 'ended the pause', `UPDATE users SET paused_at=NULL WHERE id=$1 AND paused_at IS NOT NULL RETURNING id`);

  // ---------- Emails ----------
  const words: Record<string, string> = { failed: 'Failed', queued: 'Waiting', sending: 'Going now', sent: 'Sent', demo: 'Test inbox' };
  app.get('/admin/mail', async c => {
    need(c, 'mail');
    const tab = ['failed', 'waiting', 'all'].includes((c.req.query as any).tab) ? (c.req.query as any).tab : 'all', w: Record<string, string> = { failed: `status='failed'`, waiting: `status IN('queued','sending')`, all: 'true' };
    const [l, n] = await Promise.all([c.db.q(`SELECT id,to_email,CASE WHEN subject LIKE 'Your sign-in code%' THEN 'Your sign-in code' ELSE subject END subject,status,tries,created_at,sent_at FROM emails WHERE ${w[tab]} ORDER BY id DESC LIMIT 60`), c.db.one(`SELECT ${Object.entries(w).map(([k, x]) => `count(*) FILTER(WHERE ${x})::int "${k}"`).join(',')} FROM emails`)]);
    return page(c, { title: 'Emails', area: 'team', body: h`<h1>Emails</h1><p class="lead">What we sent and what got stuck. The text of an email is not shown here.</p><nav class="pills" aria-label="Show">${[['all', 'All'], ['waiting', 'Waiting'], ['failed', 'Failed']].map(([k, t]) => h`<a href="/admin/mail?tab=${k}"${k === tab ? raw(' aria-current="true"') : ''}>${t} <b>${n![k]}</b></a>`)}</nav>
${l.length ? h`<ul class="lines">${l.map(m => h`<li><span><b>${m.subject}</b><br>To ${hidden(m.to_email)}, ${when(m.created_at)}${m.tries > 1 ? `, ${m.tries} tries` : ''}</span><span class="end"><span class="tag ${m.status === 'failed' ? 'late' : m.status === 'sent' ? 'solved' : ''}">${words[m.status]}</span>${m.status === 'failed' && m.subject !== 'Your sign-in code' ? h`<form method="post" action="/admin/mail/${m.id}"><button class="btn line small">Send again</button></form>` : ''}</span></li>`)}</ul>` : h`<div class="empty"><h2>Nothing here</h2></div>`}` });
  });
  app.post('/admin/mail/:id', async (c, _b, p) => {
    const u = need(c, 'mail'), m = await c.db.one(`UPDATE emails SET status='queued', tries=0 WHERE id=$1 AND status='failed' AND subject NOT LIKE 'Your sign-in code%' RETURNING id`, [num(p.id)]);
    if (!m) throw new Oops('This email is not waiting to be sent again.', 409);
    await audit(c.db, u.id, 'sent an email again', 'email ' + m.id);
    return back(c, '/admin/mail', 'done');
  });

  // ---------- Opened questions, checked afterwards ----------
  app.get('/admin/openings', async c => {
    const u = need(c, 'openings'), l = await c.db.q(`SELECT o.*,u.name,q.ref,k.name checker FROM openings o JOIN users u ON u.id=o.user_id JOIN questions q ON q.id=o.question_id LEFT JOIN users k ON k.id=o.checked_by ORDER BY o.checked_at IS NOT NULL, o.id DESC LIMIT 100`);
    return page(c, { title: 'Opened questions', area: 'team', body: h`<h1>Opened questions</h1><p class="lead">Each time someone opened a private conversation, and why. Check that the reason was good. You cannot check your own.</p>${l.length ? l.map(o => h`<article class="card"><div class="qrow"><div><h3>${o.name} opened <a href="/admin/threads/${o.ref}">${o.ref}</a></h3><p>${when(o.created_at)}. ${o.reason}</p></div><span class="tag ${o.checked_at ? 'solved' : 'new'}">${o.checked_at ? 'Checked' : 'To check'}</span></div>${o.checked_at ? h`<p class="fine">${o.checker}, ${when(o.checked_at)}${o.check_note ? `: ${o.check_note}` : ''}</p>` : o.user_id === u.id ? h`<p class="fine">Another admin checks this one.</p>` : h`<form class="inline" method="post" action="/admin/openings/${o.id}"><input name="note" maxlength="300" aria-label="Note" placeholder="Note, if something was wrong"><button class="btn line small">Mark as checked</button></form>`}</article>`) : h`<div class="empty"><h2>Nobody has opened a conversation</h2></div>`}` });
  });
  app.post('/admin/openings/:id', async (c, b, p) => {
    const u = need(c, 'openings'), o = await c.db.one(`UPDATE openings SET checked_by=$2,checked_at=now(),check_note=$3 WHERE id=$1 AND user_id<>$2 AND checked_at IS NULL RETURNING question_id`, [num(p.id), u.id, str(b, 'note', 300)]);
    if (!o) throw new Oops('Another admin must check this one, or it is checked already.', 409);
    await audit(c.db, u.id, 'checked an opening', (await c.db.one(`SELECT ref FROM questions WHERE id=$1`, [o.question_id]))!.ref, str(b, 'note', 300));
    return back(c, '/admin/openings', 'saved');
  });

  // ---------- Settings ----------
  const settings = async (c: C, error = '') => {
    need(c, 'settings');
    const [p, log] = await Promise.all([pauses(c.db), c.db.q(`SELECT a.*,u.name FROM audit a LEFT JOIN users u ON u.id=a.actor_id WHERE action IN('changed setting','paused service','ended service pause') ORDER BY a.id DESC LIMIT 10`)]);
    return page(c, { title: 'Settings and pauses', area: 'team', error, status: error ? 400 : 200, body: h`<h1>Settings and pauses</h1><p class="lead">Changes work at once, for everyone. We record who made them.</p>
<form class="card form" method="post"><h2>Limits and fee</h2><div class="grid two2">${Object.entries(editable).map(([k, [l, a, b]]) => h`<label>${l}<input name="${k}" type="number" required min="${a}" max="${b}"${k === 'fee' ? raw(' step="8"') : ''} value="${(rules as any)[k]}">${k === 'fee' ? h`<small>Must divide by 8, so that quarterly payments are whole rupees. People who already chose a plan keep their old price.</small>` : ''}</label>`)}</div><label>Reason<input name="reason" required maxlength="300" placeholder="Who decided this, and when"></label><button class="btn">Save settings</button></form>
<h2 id="pauses">Pauses</h2><p>During a pause nobody can send a new question for that place and subject. They see your message and the official phone numbers instead. Questions already sent carry on.</p>
${p.map(x => h`<form class="card qrow" method="post" action="/admin/pauses/${x.id}/end"><div><h3>${subjects[x.subject] ?? 'All subjects'} in ${x.state || 'all of India'}</h3><p>${x.message}</p><p>${x.name}, ${when(x.created_at)}</p></div><button class="btn">End this pause</button></form>`)}
<form class="card form" method="post" action="/admin/pauses"><h3>Start a pause</h3><div class="grid two2"><label>Place<select name="state">${options(states, '', 'All of India')}</select></label><label>Subject<select name="subject">${options(subjects, '', 'All subjects')}</select></label></div><label>What people will read<textarea name="message" rows="3" required maxlength="400" placeholder="We cannot take new tax questions this week. Please try again after Monday."></textarea></label><button class="btn danger">Start the pause</button></form>
${log.length ? h`<h2>Recent changes</h2><ul class="lines">${log.map(l => h`<li><span><b>${l.name}</b>: ${l.action}, ${l.target}. ${l.reason}</span><time>${when(l.created_at)}</time></li>`)}</ul>` : ''}` });
  };
  app.get('/admin/settings', c => settings(c));
  app.post('/admin/settings', async (c, b) => {
    const u = need(c, 'settings'), reason = str(b, 'reason', 300), next: [Setting, number][] = [];
    if (!reason) return settings(c, 'Write the reason.');
    for (const [k, [l, lo, hi]] of Object.entries(editable) as [Setting, readonly [string, number, number]][]) {
      if (k === 'budget' && b[k] === undefined) continue;
      const v = num(b[k]);
      if (v < lo || v > hi || (k === 'fee' && v % 8)) return settings(c, `${l}: use a whole number from ${lo} to ${hi.toLocaleString('en-IN')}${k === 'fee' ? ' that divides by 8' : ''}.`);
      if (k === 'budget' && !/^\d+$/.test(String(b[k] ?? ''))) return settings(c, `${l}: use a whole number.`);
      if (v !== (rules as any)[k]) next.push([k, v]);
    }
    await c.db.tx(async t => { for (const [k, v] of next) { await t.q(`INSERT INTO settings(key,value,by_id) VALUES($1,$2,$3) ON CONFLICT(key) DO UPDATE SET value=excluded.value,by_id=excluded.by_id,updated_at=now()`, [k, v, u.id]); await audit(t, u.id, 'changed setting', `${editable[k][0]}: ${k === 'fee' ? rupees((rules as any)[k]) : (rules as any)[k]} to ${k === 'fee' ? rupees(v) : v}`, reason) } });
    await loadSettings(c.db);
    return back(c, '/admin/settings', 'saved');
  });
  app.post('/admin/pauses', async (c, b) => {
    const u = need(c, 'settings'), state = states.includes(b.state) ? b.state : '', subject = subjects[b.subject] ? b.subject : '', message = str(b, 'message', 400);
    if (message.length < 15) return settings(c, 'Write what people will read during the pause.');
    if (await c.db.one(`SELECT 1 FROM pauses WHERE ended_at IS NULL AND state=$1 AND subject=$2`, [state, subject])) return settings(c, 'There is already a pause for that place and subject.');
    await c.db.tx(async t => { await t.q(`INSERT INTO pauses(state,subject,message,by_id) VALUES($1,$2,$3,$4)`, [state, subject, message, u.id]); await audit(t, u.id, 'paused service', `${subjects[subject] ?? 'All subjects'} in ${state || 'all of India'}`, message) });
    return back(c, '/admin/settings', 'saved');
  });
  app.post('/admin/pauses/:id/end', async (c, _b, p) => {
    const u = need(c, 'settings'), x = await c.db.one(`UPDATE pauses SET ended_at=now() WHERE id=$1 AND ended_at IS NULL RETURNING state,subject`, [num(p.id)]);
    if (!x) throw new Oops('This pause has already ended.', 409);
    await audit(c.db, u.id, 'ended service pause', `${subjects[x.subject] ?? 'All subjects'} in ${x.state || 'all of India'}`);
    return back(c, '/admin/settings', 'saved');
  });
}
