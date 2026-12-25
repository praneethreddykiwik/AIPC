import { h, raw, day, when, plural, rupees, type Raw } from '../html.ts';
import { page, options, back, str, need, num, type App, type C } from '../web.ts';
import { professions, roleNames, rules, subjects } from '../config.ts';
import * as Qn from '../questions.ts';
import { may, rights, strongRoles } from '../access.ts';
import { membership } from '../membership.ts';
import { audit } from './office.ts';
import { ago, did, hidden, skip } from './admin.ts';
import { checkGive, dateIn, give } from './roles.ts';
import type { Q, Row } from '../db.ts';

const { Oops } = Qn;
const like = (s: string) => s.replace(/[\\%_]/g, '\\$&');
const place = (x: Row) => [x.district, x.state].filter(Boolean).join(', ') || 'Not given';
/** A length of time in hours, in words. */
export const long = (n: any) => { const x = Number(n); return x < 1 ? plural(Math.max(1, Math.round(x * 60)), 'minute') : x < 48 ? plural(Math.round(x), 'hour') : plural(Math.round(x / 24), 'day') };

// ---------- How people respond ----------
/** Each kind of work: what it is called, and the time limit in hours when there is one. */
export const jobs: Record<string, { name: string; one: string; limit?: () => number }> = {
  answer: { name: 'Answers written', one: 'Wrote an answer', limit: () => rules.hoursToAnswer },
  check: { name: 'Answers checked', one: 'Checked an answer' },
  pass: { name: 'Questions passed on', one: 'Passed a question on', limit: () => rules.hoursToAssign },
  back: { name: 'Questions returned', one: 'Returned a question' },
  verify: { name: 'Applications decided', one: 'Decided an application' },
  complaint: { name: 'Complaints answered', one: 'Answered a complaint' },
  support: { name: 'Support messages', one: 'Wrote as support' },
};
/**
 * One line for each finished piece of work, with when it reached the person and when they finished it.
 * An expert's clock starts again when the visitor replies or the reviewer sends the answer back, so waiting for others never counts against them.
 */
export const work = `(
  SELECT e.actor_id who, CASE e.type WHEN 'review' THEN 'answer' WHEN 'delegated' THEN 'pass' WHEN 'returned_to_head' THEN 'back' WHEN 'support_wrote' THEN 'support' ELSE 'check' END job, q.ref, q.subject about, e.created_at done,
    CASE e.type
      WHEN 'review' THEN GREATEST((SELECT max(x.created_at) FROM events x WHERE x.question_id=e.question_id AND x.id<e.id AND x.type IN('delegated','sent_back')), (SELECT max(m.created_at) FROM messages m WHERE m.question_id=e.question_id AND m.kind='reply' AND m.created_at<e.created_at))
      WHEN 'delegated' THEN (SELECT max(x.created_at) FROM events x WHERE x.question_id=e.question_id AND x.id<e.id AND x.type IN('received','returned_to_head','moved','escalated','corrected','reopened'))
      WHEN 'returned_to_head' THEN (SELECT max(x.created_at) FROM events x WHERE x.question_id=e.question_id AND x.id<e.id AND x.type='delegated')
      WHEN 'support_wrote' THEN NULL
      ELSE (SELECT max(x.created_at) FROM events x WHERE x.question_id=e.question_id AND x.id<e.id AND x.type='review') END came,
    e.type='sent_back' AS no
  FROM events e JOIN questions q ON q.id=e.question_id WHERE e.actor_id IS NOT NULL AND e.type IN('review','delegated','returned_to_head','support_wrote','approved','sent_back')
  UNION ALL SELECT decided_by, 'verify', ref, profession, decided_at, created_at, status='rejected' FROM applications WHERE decided_by IS NOT NULL AND decided_at IS NOT NULL
  UNION ALL SELECT a.actor_id, 'complaint', x.ref, x.about, a.created_at, x.created_at, false FROM audit a JOIN complaints x ON x.ref=a.target WHERE a.action='answered complaint'
) w`;
const spans: Record<string, [string, number]> = { week: ['7 days', 7], month: ['30 days', 30], quarter: ['90 days', 90], year: ['One year', 365], all: ['All time', 36500] };
const spanOf = (c: C) => { const s = String((c.req.query as any).days ?? ''); return Object.hasOwn(spans, s) ? s : 'month' };
const spanNav = (go: string, now: string) => h`<nav class="pills" aria-label="Time">${Object.entries(spans).map(([k, [n]]) => h`<a href="${go}${go.includes('?') ? '&' : '?'}days=${k}"${k === now ? raw(' aria-current="true"') : ''}>${n}</a>`)}</nav>`;
/** Totals for each person and job. The usual time is the middle one, so one very slow case does not hide the rest. */
export const totals = (db: Q, days: number, who = 0) => db.q(`SELECT who, job, count(*)::int n, count(*) FILTER(WHERE no)::int no, percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM done-came)/3600) FILTER(WHERE came IS NOT NULL) usual, max(extract(epoch FROM done-came)/3600) slowest,
  count(*) FILTER(WHERE came IS NOT NULL AND done-came<=make_interval(hours=>CASE job WHEN 'answer' THEN $2::int WHEN 'pass' THEN $3::int ELSE 0 END))::int intime, count(came)::int timed, max(done) latest
  FROM ${work} WHERE done>now()-make_interval(days=>$1) AND ($4=0 OR who=$4) GROUP BY who, job`, [days, rules.hoursToAnswer, rules.hoursToAssign, who]);
const inTime = (x: Row) => jobs[x.job].limit && x.timed ? h`${x.intime} of ${x.timed}` : '–';

// ---------- What a person did ----------
/** Everything one person did on the site, in one list. $1 is the person and $2 their email. The words they wrote are left out. */
const acts = `(
  SELECT at, 'sign' kind, 'Signed in' what, '' about, '' why, '' ref FROM signins WHERE user_id=$1
  UNION ALL SELECT created_at, 'team', action, target, reason, '' FROM audit WHERE actor_id=$1
  UNION ALL SELECT e.created_at, 'work', e.type, '', '', q.ref FROM events e JOIN questions q ON q.id=e.question_id WHERE e.actor_id=$1 AND NOT e.type=ANY($3::text[])
  UNION ALL SELECT created_at, 'own', 'Asked a question', '', '', ref FROM questions WHERE email=$2
  UNION ALL SELECT created_at, 'member', 'Applied to be a member', profession, '', '' FROM applications WHERE user_id=$1
  UNION ALL SELECT p.paid_at, 'member', 'Paid for membership', 'Receipt '||coalesce(p.receipt,''), '', '' FROM payments p JOIN memberships m ON m.id=p.membership_id WHERE m.user_id=$1 AND p.paid_at IS NOT NULL
  UNION ALL SELECT created_at, 'member', CASE WHEN parent_id IS NULL THEN 'Started a member discussion' ELSE 'Replied in a member discussion' END, title, '', '' FROM talks WHERE author_id=$1
  UNION ALL SELECT s.created_at, 'member', CASE s.status WHEN 'cancelled' THEN 'Gave back a place at an event' ELSE 'Signed up for an event' END, p.title, '', '' FROM signups s JOIN posts p ON p.id=s.post_id WHERE s.user_id=$1
  UNION ALL SELECT created_at, 'member', 'Offered to help', title, '', '' FROM offers WHERE user_id=$1
  UNION ALL SELECT l.done_at, 'member', 'Finished a lesson', x.title, '', '' FROM learned l JOIN lessons x ON x.id=l.lesson_id WHERE l.user_id=$1
  UNION ALL SELECT granted_at, 'team', 'Got a role', role, '', '' FROM grants WHERE user_id=$1
) a`;
const kinds: Record<string, string> = { all: 'Everything', sign: 'Sign-ins', work: 'Questions handled', team: 'Team actions', member: 'Membership and community', own: 'Own questions' };
const doing = (x: Row) => x.kind === 'work' ? did[x.what] ?? x.what.replaceAll('_', ' ') : x.what[0].toUpperCase() + x.what.slice(1);
export const seenAt = `GREATEST((SELECT max(at) FROM signins s WHERE s.user_id=u.id),(SELECT max(created_at) FROM audit a WHERE a.actor_id=u.id),(SELECT max(created_at) FROM events e WHERE e.actor_id=u.id))`;

// ---------- Members ----------
/** One line for each member and applicant, with a single status. */
export const memberList = `(
  SELECT u.id,u.name,u.email,u.district,u.state,u.profession,m.number,m.starts_at since,m.ends_at ends,(SELECT coalesce(sum(p.amount),0)::int FROM payments p WHERE p.membership_id=m.id AND p.paid_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM refunds r WHERE r.payment_id=p.id AND r.status='agreed')) paid,
    CASE WHEN m.ends_at<now() THEN 'ended' WHEN EXISTS(SELECT 1 FROM payments p WHERE p.membership_id=m.id AND p.term=m.term AND p.paid_at IS NULL AND p.due_at<now()) THEN 'due' WHEN m.ends_at<now()+interval '60 days' THEN 'ending' ELSE 'active' END st
  FROM memberships m JOIN users u ON u.id=m.user_id WHERE u.closed_at IS NULL
  UNION ALL SELECT u.id,u.name,u.email,u.district,u.state,a.profession,a.ref,a.created_at,NULL,0,CASE a.status WHEN 'sent' THEN 'check' WHEN 'more' THEN 'more' WHEN 'approved' THEN 'topay' ELSE 'refused' END
  FROM users u JOIN LATERAL (SELECT * FROM applications a WHERE a.user_id=u.id ORDER BY a.id DESC LIMIT 1) a ON true WHERE u.closed_at IS NULL AND NOT EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=u.id)
) m`;
export const states: Record<string, [string, string]> = { active: ['Active', 'solved'], ending: ['Ends within 60 days', 'waiting'], due: ['Payment due', 'late'], ended: ['Ended', 'closed'], check: ['Being checked', 'new'], more: ['Needs more proof', 'waiting'], topay: ['Approved, not paid', 'new'], refused: ['Not approved', 'late'] };
export const memberTag = (st: string) => h`<span class="tag ${states[st][1]}">${states[st][0]}</span>`;

export function peoplePages(app: App) {
  // Everyone who has an account.
  app.get('/admin/accounts', async c => {
    const u = need(c, 'accounts'), f = c.req.query as any, all = may(u, 'watch'), text = str(f, 'q', 200), role = Object.hasOwn(roleNames, f.role) ? f.role as string : '', n = Math.max(1, num(f.page));
    const show = text ? '' : ['team', 'members', 'paused'].includes(f.show) ? f.show : role ? 'team' : all ? 'everyone' : '', ask = !!show || text.length >= 3;
    const where = text ? `(u.name ILIKE '%'||$1||'%' OR u.email ILIKE '%'||$1||'%' OR (length($1)>=10 AND u.phone LIKE '%'||$1||'%'))` : `$1='' AND ${({ team: `EXISTS(SELECT 1 FROM live_grants g WHERE g.user_id=u.id AND ($2='' OR g.role=$2))`, members: `EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=u.id AND m.ends_at>now())`, paused: 'u.paused_at IS NOT NULL' } as any)[show] ?? 'true'}`;
    const [l, k] = await Promise.all([
      ask ? c.db.q(`SELECT u.id,u.name,u.email,u.district,u.state,u.profession,u.paused_at,u.created_at,(SELECT string_agg(DISTINCT g.role,',') FROM live_grants g WHERE g.user_id=u.id) roles,EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=u.id AND m.ends_at>now()) member,${seenAt} seen FROM users u WHERE u.closed_at IS NULL AND ${where} AND $2::text IS NOT NULL ORDER BY ${text || show === 'team' ? 'u.name' : 'seen DESC NULLS LAST, u.id DESC'} LIMIT 41 OFFSET $3`, [like(text), role, (n - 1) * 40]) : [],
      c.db.one(`SELECT count(*)::int everyone, count(*) FILTER(WHERE EXISTS(SELECT 1 FROM live_grants g WHERE g.user_id=u.id))::int team, count(*) FILTER(WHERE EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=u.id AND m.ends_at>now()))::int members, count(*) FILTER(WHERE paused_at IS NOT NULL)::int paused FROM users u WHERE closed_at IS NULL`),
    ]);
    const to = (o: Record<string, any>) => '/admin/accounts?' + new URLSearchParams(Object.entries({ show, role, q: text, ...o }).filter(x => x[1]).map(([a, b]) => [a, String(b)])).toString();
    return page(c, { title: 'Accounts', area: 'team', body: h`<h1>Accounts</h1><p class="lead">${all ? 'Everyone who has signed in. Open a person to see their role, their work, their membership and what they did.' : 'Find a person to help them sign in, or to see where they are stuck.'}</p>${may(u, 'people') ? h`<p><a class="btn" href="/office/people">Add someone or give a role</a></p>` : ''}
<form class="find" action="/admin/accounts"><input name="q" value="${text}" minlength="3" maxlength="200" aria-label="Find an account" placeholder="Name, email or phone"><button class="btn">Find</button></form>
<nav class="pills" aria-label="Show">${([...(all ? [['everyone', 'Everyone']] : []), ['team', 'AIPC team'], ...(all ? [['members', 'Members']] : []), ['paused', 'Paused']] as [string, string][]).map(([a, b]) => h`<a href="/admin/accounts?show=${a}"${a === show ? raw(' aria-current="true"') : ''}>${b} <b>${k![a]}</b></a>`)}</nav>
${show === 'team' ? h`<form class="find" action="/admin/accounts"><input type="hidden" name="show" value="team"><select name="role" aria-label="Role">${options(roleNames, role, 'Any role')}</select><button class="btn line">Filter</button></form>` : ''}
${l.slice(0, 40).map(x => h`<a class="card link qrow" href="/admin/accounts/${x.id}"><div><h3>${x.name || 'No name yet'}</h3><p>${hidden(x.email)}. ${x.profession ? `${x.profession}. ` : ''}${place(x) === 'Not given' ? 'Place not given' : place(x)}. ${x.seen ? `Last active ${ago(x.seen)}.` : `Since ${day(x.created_at)}.`}</p></div><span>${x.paused_at ? h`<span class="tag late">Paused</span> ` : ''}${x.member ? h`<span class="tag solved">Member</span> ` : ''}${(x.roles ?? '').split(',').filter(Boolean).map((r: string) => h`<span class="tag">${roleNames[r]}</span> `)}</span></a>`)}${!l.length && (text || show) ? h`<div class="empty"><h2>Nobody found</h2><p>${text && text.length < 3 ? 'Type at least three letters.' : 'Check the spelling. A person gets an account when they first sign in.'}</p></div>` : ''}
<p>${n > 1 ? h`<a href="${to({ page: n - 1 })}">Previous page</a> ` : ''}${l.length > 40 ? h`<a href="${to({ page: n + 1 })}">Next page</a>` : ''}</p>` });
  });

  // One person. Support sees the first part. The rest is for admins.
  const account = async (c: C, id: number, error = '', want = '') => {
    const u = need(c, 'accounts'), f = c.req.query as any, x = await c.db.one(`SELECT id,name,email,phone,state,district,profession,available,created_at,paused_at,closed_at,totp<>'' AS second,(SELECT count(*)::int FROM sessions s WHERE s.user_id=u.id AND expires_at>now()) sessions,(SELECT max(at) FROM signins s WHERE s.user_id=u.id) signed,${seenAt} seen,(SELECT count(*)::int FROM emails e WHERE e.to_email=u.email AND status='failed') failed FROM users u WHERE id=$1 AND closed_at IS NULL`, [id]);
    if (!x) throw new Oops('Account not found.', 404);
    const watch = may(u, 'watch'), people = may(u, 'people'), tabs: [string, string][] = [['about', 'About'], ...(watch ? [['work', 'Work'], ['membership', 'Membership'], ['activity', 'Activity']] as [string, string][] : []), ...(people ? [['roles', 'Roles']] as [string, string][] : [])];
    const tab = tabs.find(t => t[0] === (want || f.tab))?.[0] ?? 'about', go = `/admin/accounts/${id}`;
    const roles = await c.db.q(`SELECT g.id,g.role,g.subject,g.credential,g.granted_at,g.expires_at,g.suspended_at,g.ended_at,c.name chapter FROM grants g LEFT JOIN chapters c ON c.id=g.chapter_id WHERE user_id=$1 ORDER BY g.ended_at DESC NULLS FIRST, g.id`, [id]), now = roles.filter(r => !r.ended_at && !(r.expires_at && new Date(r.expires_at) < new Date()));
    const part = await ({ about, work: workTab, membership: memberTab, activity, roles: roleTab } as Record<string, (c: C, x: Row, roles: Row[], now: Row[]) => Promise<Raw>>)[tab](c, x, roles, now);
    return page(c, { title: x.name || 'Account', area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/admin/accounts">Back to accounts</a></p><h1${x.name ? raw(' data-as-written') : ''}>${x.name || 'No name yet'}</h1>
<p>${now.map(r => h`<span class="tag${r.suspended_at ? ' late' : ''}">${roleNames[r.role]}${r.chapter ? `, ${r.chapter}` : r.subject ? `, ${subjects[r.subject]}` : ''}</span> `)}${now.length ? '' : 'An ordinary account, without a team role. '}${x.seen ? h`Last active ${ago(x.seen)}.` : ''}</p>${x.paused_at ? h`<p class="note bad"><b>Paused since ${day(x.paused_at)}.</b> This person cannot sign in. They can still ask for help and read their answers through the private links we email.</p>` : ''}
${tabs.length > 1 ? h`<nav class="pills" aria-label="About this person">${tabs.map(([k, n]) => h`<a href="${go}${k === 'about' ? '' : '?tab=' + k}"${k === tab ? raw(' aria-current="page"') : ''}>${n}</a>`)}</nav>` : ''}${part}` });
  };

  const about = async (c: C, x: Row, _r: Row[], now: Row[]) => {
    const u = c.user!, id = x.id, go = `/admin/accounts/${id}`, stop = may(u, 'stop') && id !== u.id;
    const [qs, a, m, log] = await Promise.all([
      c.db.q(`SELECT ref,subject,status,created_at FROM questions WHERE email=$1 ORDER BY id DESC LIMIT 20`, [x.email]), c.db.one(`SELECT ref,status,created_at FROM applications WHERE user_id=$1 ORDER BY id DESC LIMIT 1`, [id]), membership(c.db, id),
      c.db.q(`SELECT a.action,a.target,a.reason,a.created_at,u.name FROM audit a LEFT JOIN users u ON u.id=a.actor_id WHERE a.target=$1 ORDER BY a.id DESC LIMIT 10`, ['account ' + id]),
    ]);
    return h`<div class="split"><div><dl class="facts card"><div><dt>Email</dt><dd>${x.email}</dd></div><div><dt>Phone</dt><dd>${x.phone || 'Not given'}</dd></div><div><dt>Place</dt><dd>${place(x)}</dd></div><div><dt>Profession</dt><dd>${x.profession || 'Not given'}</dd></div><div><dt>Account since</dt><dd>${day(x.created_at)}</dd></div><div><dt>Signed in on</dt><dd>${plural(x.sessions, 'device')}</dd></div><div><dt>Last sign-in</dt><dd>${x.signed ? when(x.signed) : 'Not lately'}</dd></div><div><dt>Second step</dt><dd>${x.second ? 'On' : 'Off'}</dd></div><div><dt>Membership</dt><dd>${m ? { active: 'Active', ended: 'Ended', 'payment due': 'Payment due' }[m.status as 'active'] : 'Not a member'}</dd></div><div><dt>Application</dt><dd>${a ? `${a.ref}: ${({ sent: 'being checked', more: 'needs more proof', approved: 'approved', rejected: 'not approved' } as any)[a.status]}` : 'None'}</dd></div></dl>
${x.failed ? h`<p class="note bad">${plural(x.failed, 'email')} to this person failed. <a href="/admin/mail?tab=failed">See emails</a></p>` : ''}
<h2>Roles</h2>${now.length ? roleLines(now) : h`<p>None. This is an ordinary account.</p>`}${may(u, 'people') ? h`<p><a href="${go}?tab=roles">Give or remove a role</a></p>` : ''}
<h2>Questions they asked</h2>${qs.length ? h`<ul class="lines">${qs.map(q => h`<li><span><a href="/admin/threads/${q.ref}">${q.ref}</a>, ${subjects[q.subject]}</span><span class="tag ${q.status}">${Qn.teamStatus[q.status]}</span></li>`)}</ul>` : h`<p>None yet.</p>`}</div>
<div>${stop ? h`<form class="card form" method="post" action="${go}/out"><h2>Sign out everywhere</h2><p>For a lost phone or a shared computer. They can sign in again with a new code.</p><label>Reason<input name="reason" required maxlength="300"></label><button class="btn line">Sign out everywhere</button></form>
${x.second ? h`<form class="card form" method="post" action="${go}/second"><h2>Turn off the second step</h2><p>Only when they lost their phone, and you are sure who you are talking to.</p><label>How did you check who they are?<input name="reason" required maxlength="300"></label><button class="btn line">Turn it off</button></form>` : ''}
<form class="card form" method="post" action="${go}/${x.paused_at ? 'resume' : 'pause'}"><h2>${x.paused_at ? 'End the pause' : 'Pause this account'}</h2><p>${x.paused_at ? 'They can sign in again, and their roles come back.' : 'It signs them out and stops new sign-ins and roles. Nothing is deleted.'}</p><label>Reason<input name="reason" required maxlength="300"></label><button class="btn ${x.paused_at ? '' : 'danger'}">${x.paused_at ? 'End the pause' : 'Pause account'}</button></form>` : h`<div class="card"><h2>${id === u.id ? 'This is you' : 'Changes'}</h2><p>${id === u.id ? 'Another admin must change your account.' : 'Only an admin can sign a person out or pause an account.'}</p></div>`}
${log.length ? h`<div class="card"><h2>What we changed</h2><ul class="lines">${log.map(l => h`<li><span><b>${l.name}</b>: ${l.action}. ${l.reason}</span><time>${when(l.created_at)}</time></li>`)}</ul></div>` : ''}</div></div>`;
  };
  const roleLines = (l: Row[]) => h`<ul class="lines">${l.map(r => h`<li><span><b>${roleNames[r.role]}</b>${r.chapter ? `, ${r.chapter}` : r.subject ? `, ${subjects[r.subject]}` : ''}${r.suspended_at ? ' (suspended)' : ''}</span><span>${r.expires_at ? `Until ${day(r.expires_at)}` : 'No end date'}</span></li>`)}</ul>`;

  const workTab = async (c: C, x: Row) => {
    const span = spanOf(c), days = spans[span][1], [t, a, l] = await Promise.all([
      totals(c.db, days, x.id),
      c.db.one(`SELECT (SELECT count(*)::int FROM questions WHERE expert_id=$1 AND status IN('assigned','waiting')) open, (SELECT count(*)::int FROM questions WHERE expert_id=$1 AND status='assigned' AND due_at<now()) late,
        count(*) FILTER(WHERE a.status='approved')::int ok, count(*) FILTER(WHERE q.status='solved')::int solved, count(*) FILTER(WHERE a.status='approved' AND EXISTS(SELECT 1 FROM messages m WHERE m.question_id=q.id AND m.kind='followup' AND m.created_at>a.updated_at))::int more,
        (SELECT count(*)::int FROM events e WHERE e.type='sent_back' AND e.created_at>now()-make_interval(days=>$2) AND (SELECT s.actor_id FROM events s WHERE s.question_id=e.question_id AND s.type='review' AND s.id<e.id ORDER BY s.id DESC LIMIT 1)=$1) fix
        FROM answers a JOIN questions q ON q.id=a.question_id WHERE a.author_id=$1 AND a.updated_at>now()-make_interval(days=>$2)`, [x.id, days]),
      c.db.q(`SELECT *, extract(epoch FROM done-came)/3600 took FROM ${work} WHERE who=$1 AND done>now()-make_interval(days=>$2) ORDER BY done DESC LIMIT 40`, [x.id, days]),
    ]), n = a!, expert = t.some(r => r.job === 'answer') || n.open || n.ok;
    return h`${spanNav(`/admin/accounts/${x.id}?tab=work`, span)}
${expert ? h`<h2>As an expert</h2><div class="nums"><div><b>${n.open}</b>With them now</div><div><b${n.late ? raw(' class="red"') : ''}>${n.late}</b>Late now</div><div><b>${n.ok}</b>Approved answers</div><div><b>${n.fix}</b>Sent back to improve</div><div><b>${n.solved}</b>Visitor said solved</div><div><b>${n.more}</b>Visitor asked for more</div></div>${x.available ? '' : h`<p class="note">This person is marked as away, so they get no new questions.</p>`}` : ''}
<h2>How they respond</h2>${t.length ? h`<div class="scroll" tabindex="0" role="region" aria-label="How they respond"><table><thead><tr><th>Work</th><th>Done</th><th>Usual time</th><th>Slowest</th><th>In time</th><th>Last one</th></tr></thead><tbody>${Object.keys(jobs).flatMap(k => t.filter(r => r.job === k)).map(r => h`<tr><td>${jobs[r.job].name}${r.job === 'check' && r.no ? h`<br><small>${r.no} sent back</small>` : r.job === 'verify' && r.no ? h`<br><small>${r.no} not approved</small>` : ''}</td><td>${r.n}</td><td>${r.usual === null ? '–' : long(r.usual)}</td><td>${r.slowest === null ? '–' : long(r.slowest)}</td><td>${inTime(r)}</td><td>${ago(r.latest)}</td></tr>`)}</tbody></table></div>
<p class="fine">Usual time is the middle one. In time means within ${rules.hoursToAnswer} hours for an answer and ${rules.hoursToAssign} hours to pass a question on. The clock stops while we wait for the visitor or the reviewer.</p>
<h2>Each piece of work</h2><ul class="lines">${l.map(r => h`<li><span><b>${jobs[r.job].one}</b>${r.no && r.job !== 'back' ? r.job === 'verify' ? ' (not approved)' : ' (sent back)' : ''}: ${/^(DEMO|AIPC|Q)-/.test(r.ref) || ['answer', 'check', 'pass', 'back', 'support'].includes(r.job) ? h`<a href="/admin/threads/${r.ref}">${r.ref}</a>` : r.ref}, ${subjects[r.about] ?? r.about}${r.took === null ? '' : h`. Took ${long(r.took)}${jobs[r.job].limit && r.took > jobs[r.job].limit!() ? h` <span class="tag late">Late</span>` : ''}`}</span><time>${when(r.done)}</time></li>`)}</ul><p class="fine">To read an answer, open its thread and write why. We record that.</p>` : h`<div class="empty"><h2>No work in this time</h2><p>Answers, checks and decisions appear here when this person finishes them.</p></div>`}`;
  };

  const memberTab = async (c: C, x: Row) => {
    const [m, l, r] = await Promise.all([membership(c.db, x.id), c.db.q(`SELECT a.ref,a.profession,a.experience,a.status,a.note,a.created_at,a.decided_at,d.name decider FROM applications a LEFT JOIN users d ON d.id=a.decided_by WHERE a.user_id=$1 ORDER BY a.id DESC`, [x.id]), c.db.q(`SELECT r.payment_id,r.status FROM refunds r JOIN payments p ON p.id=r.payment_id JOIN memberships m ON m.id=p.membership_id WHERE m.user_id=$1`, [x.id])]);
    const words: Record<string, string> = { sent: 'Being checked', more: 'Needs more proof', approved: 'Approved', rejected: 'Not approved' };
    return h`<h2>Membership</h2>${m ? h`<dl class="facts card"><div><dt>Status</dt><dd>${{ active: 'Active', ended: 'Ended', 'payment due': 'Payment due' }[m.status as 'active']}</dd></div><div><dt>Number</dt><dd>${m.number}</dd></div><div><dt>Member since</dt><dd>${day(m.starts_at)}</dd></div><div><dt>Valid until</dt><dd>${day(m.ends_at)}</dd></div><div><dt>Next payment</dt><dd>${m.next ? `${rupees(m.next.amount)} on ${day(m.next.due_at)}` : 'Nothing due'}</dd></div></dl>
${m.history.length ? h`<div class="scroll" tabindex="0" role="region" aria-label="Payments"><table><thead><tr><th>Payment</th><th>Amount</th><th>Due</th><th>Paid</th></tr></thead><tbody>${m.history.map((p: Row) => { const back = r.find(z => z.payment_id === p.id); return h`<tr><td>Part ${p.part}${m.term > 1 ? `, term ${p.term}` : ''}</td><td>${rupees(p.amount)}</td><td>${day(p.due_at)}</td><td>${p.paid_at ? h`${day(p.paid_at)}<br><small>${p.receipt}${back?.status === 'agreed' ? ', refunded' : back?.status === 'asked' ? ', refund asked for' : ''}</small>` : new Date(p.due_at) < new Date() ? h`<b class="red">Late</b>` : 'Not yet'}</td></tr>` })}</tbody></table></div>` : h`<p>This membership came from the old member list, so no payment is shown here.</p>`}` : h`<p>This person is not a member.</p>`}
<h2>Applications</h2>${l.length ? h`<ul class="lines">${l.map(a => h`<li><span><b>${a.ref}: ${words[a.status]}</b><br>${a.profession}, ${a.experience}.${a.decider ? ` Decided by ${a.decider.replace(/\.$/, '')} on ${day(a.decided_at)}.` : ''}${a.note ? h` <span data-as-written>${a.note}</span>` : ''}</span><time>${day(a.created_at)}</time></li>`)}</ul>` : h`<p>None.</p>`}<p class="fine">Only the verification team opens proof documents.</p>`;
  };

  const activity = async (c: C, x: Row) => {
    const f = c.req.query as any, kind = Object.hasOwn(kinds, f.kind) ? f.kind as string : 'all', n = Math.max(1, num(f.page)), go = `/admin/accounts/${x.id}?tab=activity`, p = [x.id, x.email, skip];
    const [l, k] = await Promise.all([c.db.q(`SELECT * FROM ${acts} WHERE ($4='all' OR kind=$4) ORDER BY at DESC LIMIT 51 OFFSET $5`, [...p, kind, (n - 1) * 50]), c.db.q(`SELECT kind,count(*)::int n FROM ${acts} GROUP BY kind`, p)]), count = (a: string) => a === 'all' ? k.reduce((s, r) => s + r.n, 0) : k.find(r => r.kind === a)?.n ?? 0;
    return h`<nav class="pills" aria-label="Show">${Object.entries(kinds).map(([a, b]) => h`<a href="${go}&kind=${a}"${a === kind ? raw(' aria-current="true"') : ''}>${b} <b>${count(a)}</b></a>`)}</nav>
<h2>What they did</h2>${l.length ? h`<ul class="lines">${l.slice(0, 50).map(r => h`<li><span><b>${doing(r)}</b>${r.ref ? h`: <a href="/admin/threads/${r.ref}">${r.ref}</a>` : r.about ? h`: ${roleNames[r.about] ?? r.about}` : ''}${r.why ? h`. ${r.why}` : ''}</span><time>${when(r.at)}</time></li>`)}</ul>` : h`<div class="empty"><h2>Nothing here yet</h2></div>`}<p>${n > 1 ? h`<a href="${go}&kind=${kind}&page=${n - 1}">Newer</a> ` : ''}${l.length > 50 ? h`<a href="${go}&kind=${kind}&page=${n + 1}">Older</a>` : ''}</p><p class="fine">Sign-ins are kept for 180 days. The words people wrote are never shown here.</p>`;
  };

  const roleTab = async (c: C, x: Row, roles: Row[], now: Row[]) => {
    const u = c.user!, ch = await c.db.q(`SELECT id,name FROM chapters ORDER BY id`), power = may(u, 'power'), old = roles.filter(r => !now.includes(r)), can = Object.values(rights).filter(r => now.some(g => !g.suspended_at && (r[2] as readonly string[]).includes(g.role)));
    return h`<div class="split"><div><h2>Roles now</h2>${now.length ? h`<ul class="lines">${now.map(r => h`<li><span><b>${roleNames[r.role]}</b>${r.chapter ? `, ${r.chapter}` : r.subject ? `, ${subjects[r.subject]}` : ''}${r.suspended_at ? ' (suspended)' : ''}<br><small>Since ${day(r.granted_at)}${r.expires_at ? `, until ${day(r.expires_at)}` : ''}</small></span>${x.id === u.id && strongRoles.includes(r.role) ? 'Your own role' : strongRoles.includes(r.role) && !power ? 'An admin decides' : h`<form class="inline" method="post" action="/office/people/${r.id}/remove"><input type="hidden" name="from" value="profile"><input name="reason" required maxlength="300" placeholder="Reason" aria-label="Reason for removing ${roleNames[r.role]}"><button class="btn line small">Remove</button></form>`}</li>`)}</ul>` : h`<p>None. This is an ordinary account.</p>`}
${can.length ? h`<details class="card"><summary>What these roles let them do (${can.length})</summary><ul class="prose">${can.map(r => h`<li>${r[1]}</li>`)}</ul></details>` : ''}
${old.length ? h`<h2>Earlier roles</h2><ul class="lines">${old.map(r => h`<li><span>${roleNames[r.role]}${r.chapter ? `, ${r.chapter}` : r.subject ? `, ${subjects[r.subject]}` : ''}</span><time>${day(r.granted_at)} to ${day(r.ended_at ?? r.expires_at)}</time></li>`)}</ul>` : ''}</div>
<div>${x.id === u.id ? h`<div class="card"><h2>This is you</h2><p>You cannot give yourself a role. Ask a colleague.</p></div>` : x.paused_at ? h`<div class="card"><h2>This account is paused</h2><p>End the pause before you give a role.</p></div>` : h`<form class="card form" method="post" action="/admin/accounts/${x.id}/role"><h2>Give a role</h2>${roleFields(ch, power)}<label>Reason<input name="reason" required maxlength="300" placeholder="Who approved this, and when"></label><button class="btn">Give role</button></form>`}</div></div>`;
  };
  const roleFields = (ch: Row[], power: boolean) => h`<label>Role<select name="role" required>${options(Object.fromEntries(Object.entries(roleNames).filter(([k]) => power || !strongRoles.includes(k))), '', 'Choose')}</select></label><label>Chapter (for heads)<select name="chapter">${options(Object.fromEntries(ch.map(k => [k.id, k.name])), '', 'None')}</select></label><label>Subject (for experts)<select name="subject">${options(subjects, '', 'None')}</select></label><label>What you checked (for experts)<input name="credential" maxlength="200" placeholder="Bar council registration seen"></label><label>Role ends (experts, admin, support, office and finance)<input type="date" name="until" value="${dateIn(null, 12)}"></label>`;
  app.get('/admin/accounts/:id', (c, _b, p) => account(c, num(p.id)));
  app.post('/admin/accounts/:id/role', async (c, b, p) => {
    need(c, 'accounts'); const u = need(c, 'people'), id = num(p.id);
    try {
      const g = await checkGive(c.db, u, b), who = await c.db.one(`SELECT * FROM users WHERE id=$1 AND closed_at IS NULL`, [id]);
      if (!who) throw new Oops('Account not found.', 404); if (who.paused_at) throw new Oops('This account is paused.');
      await c.db.tx(t => give(t, u, who, g));
    } catch (e) { if (e instanceof Oops && ![403, 404].includes(e.code)) return account(c, id, e.message, 'roles'); throw e }
    return back(c, `/admin/accounts/${id}?tab=roles`, 'saved');
  });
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

  // ---------- The whole team, side by side ----------
  app.get('/admin/responses', async c => {
    need(c, 'watch');
    const span = spanOf(c), role = Object.hasOwn(roleNames, (c.req.query as any).role) ? (c.req.query as any).role as string : '', [t, l] = await Promise.all([
      totals(c.db, spans[span][1]),
      c.db.q(`SELECT u.id,u.name,u.email,u.available,string_agg(DISTINCT g.role,',') roles,${seenAt} seen,(SELECT count(*)::int FROM questions q WHERE q.expert_id=u.id AND q.status IN('assigned','waiting')) open,(SELECT count(*)::int FROM questions q WHERE q.expert_id=u.id AND q.status='assigned' AND q.due_at<now()) late FROM live_grants g JOIN users u ON u.id=g.user_id GROUP BY u.id HAVING $1='' OR $1=ANY(array_agg(g.role)) ORDER BY late DESC, u.name`, [role]),
    ]), go = `/admin/responses${role ? '?role=' + role : ''}`;
    return page(c, { title: 'How the team responds', area: 'team', body: h`<h1>How the team responds</h1><p class="lead">What each person finished, and how long it usually takes them. Open a name to see every piece of work.</p>${spanNav(go, span)}
<form class="find" action="/admin/responses"><input type="hidden" name="days" value="${span}"><select name="role" aria-label="Role">${options(roleNames, role, 'Any role')}</select><button class="btn line">Filter</button></form>
${l.length ? h`<div class="scroll" tabindex="0" role="region" aria-label="How the team responds"><table><thead><tr><th>Person</th><th>Finished</th><th>Usual time</th><th>In time</th><th>With them now</th><th>Last active</th></tr></thead><tbody>${l.map(x => { const mine = Object.keys(jobs).flatMap(k => t.filter(r => r.who === x.id && r.job === k)), lines = (fn: (r: Row) => unknown) => mine.length ? mine.map(r => h`<div>${fn(r)}</div>`) : '–'; return h`<tr><td><a href="/admin/accounts/${x.id}?tab=work&days=${span}"><b>${x.name || hidden(x.email)}</b></a><br><small>${x.roles.split(',').map((r: string) => roleNames[r]).join(', ')}${x.available ? '' : ' (away)'}</small></td><td>${mine.length ? lines(r => `${jobs[r.job].name}: ${r.n}`) : 'Nothing yet'}</td><td>${lines(r => r.usual === null ? '–' : long(r.usual))}</td><td>${lines(inTime)}</td><td>${x.open}${x.late ? h` <b class="red">${x.late} late</b>` : ''}</td><td>${x.seen ? ago(x.seen) : 'Never'}</td></tr>` })}</tbody></table></div>` : h`<div class="empty"><h2>Nobody has this role</h2><p><a href="/office/people">Give someone the role</a></p></div>`}
<p class="fine">These numbers show where help is needed. A slow answer can mean a hard question, so open the work before you judge.</p>` });
  });

  // ---------- Members ----------
  app.get('/admin/members', async c => {
    need(c, 'watch');
    const f = c.req.query as any, st = Object.hasOwn(states, f.st) ? f.st as string : '', text = str(f, 'q', 100), job = professions.includes(f.job) ? f.job as string : '', n = Math.max(1, num(f.page)), p = [like(text), job], w = `($1='' OR m.name ILIKE '%'||$1||'%' OR m.email ILIKE '%'||$1||'%' OR m.number ILIKE '%'||$1||'%') AND ($2='' OR m.profession=$2)`;
    const [l, k, old] = await Promise.all([c.db.q(`SELECT * FROM ${memberList} WHERE ${w} AND ($3='' OR st=$3) ORDER BY since DESC LIMIT 51 OFFSET $4`, [...p, st, (n - 1) * 50]), c.db.q(`SELECT st,count(*)::int n FROM ${memberList} WHERE ${w} GROUP BY st`, p), c.db.one(`SELECT count(*)::int n FROM old_members o JOIN imports i ON i.id=o.import_id WHERE o.claimed_at IS NULL AND i.added_at IS NOT NULL`)]);
    const to = (o: Record<string, any>) => '/admin/members?' + new URLSearchParams(Object.entries({ st, q: text, job, ...o }).filter(x => x[1]).map(([a, b]) => [a, String(b)])).toString(), count = (s: string) => k.find(r => r.st === s)?.n ?? 0;
    return page(c, { title: 'Members', area: 'team', body: h`<h1>Members</h1><p class="lead">Who is a member, who is joining, and who needs a reminder.</p>
<form class="find" action="/admin/members"><input name="q" value="${text}" maxlength="100" aria-label="Find a member" placeholder="Name, email or member number"><select name="job" aria-label="Profession">${options(professions, job, 'Any profession')}</select><button class="btn">Find</button></form>
<nav class="pills" aria-label="Status"><a href="${to({ st: '' })}"${st ? '' : raw(' aria-current="true"')}>All <b>${k.reduce((s, r) => s + r.n, 0)}</b></a>${Object.entries(states).map(([a, [b]]) => h`<a href="${to({ st: a })}"${a === st ? raw(' aria-current="true"') : ''}>${b} <b>${count(a)}</b></a>`)}</nav>
${l.length ? h`<div class="scroll" tabindex="0" role="region" aria-label="Members"><table><thead><tr><th>Name</th><th>Profession</th><th>Status</th><th>Valid until</th><th>Paid</th></tr></thead><tbody>${l.slice(0, 50).map(x => h`<tr><td><a href="/admin/accounts/${x.id}?tab=membership"><b>${x.name || hidden(x.email)}</b></a><br><small>${x.number}, ${place(x)}</small></td><td>${x.profession || 'Not given'}</td><td>${memberTag(x.st)}<br><small>Since ${day(x.since)}</small></td><td>${x.ends ? day(x.ends) : '–'}</td><td>${x.paid ? rupees(x.paid) : '–'}</td></tr>`)}</tbody></table></div>` : h`<div class="empty"><h2>Nobody here</h2><p>Try another filter.</p></div>`}<p>${n > 1 ? h`<a href="${to({ page: n - 1 })}">Previous page</a> ` : ''}${l.length > 50 ? h`<a href="${to({ page: n + 1 })}">Next page</a>` : ''}</p>${old!.n ? h`<p class="note">Not confirmed yet from the old member list: ${old!.n}. <a href="/admin/old-members">See the old members</a></p>` : ''}` });
  });
}
