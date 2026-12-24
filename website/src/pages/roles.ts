import { h, day, when, type Raw } from '../html.ts';
import { page, options, back, str, need, num, type App, type C } from '../web.ts';
import { roleNames, subjects } from '../config.ts';
import { isMember, Oops } from '../questions.ts';
import { may, rights, strongRoles } from '../access.ts';
import { type User } from '../auth.ts';
import { sendEmail } from '../email.ts';
import { audit } from './office.ts';
import type { Db, Q, Row } from '../db.ts';

/** The end of a chosen day in India. It must be in the future, and not further away than the limit. */
export const until = (s: string, years: number) => { const d = /^\d{4}-\d\d-\d\d$/.test(s) ? new Date(s + 'T23:59:00+05:30') : null; return d && +d > Date.now() && +d < Date.now() + years * 366 * 864e5 ? d.toISOString() : null };
export const dateIn = (d: any, months = 0) => { const x = d ? new Date(d) : new Date(); if (!d) x.setMonth(x.getMonth() + months); return new Date(+x + 5.5 * 36e5).toISOString().slice(0, 10) };

/** Roles a person may ask for. Admin, support, office and finance come only by invitation from an admin. */
export const askable = ['expert', 'head', 'reviewer', 'verifier'];
const inviteDays = 14;
export type Give = { role: string; chapter: number | null; subject: string; credential: string; ends: string | null; reason: string };

/** Checks one role before it is given or offered. Every way to give a role passes through here. */
export async function checkGive(db: Q, u: User, b: any): Promise<Give> {
  const role = str(b, 'role'), reason = str(b, 'reason', 300), strong = strongRoles.includes(role);
  if (!Object.hasOwn(roleNames, role) || !reason) throw new Oops('Choose a role and write the reason.');
  if (strong && !may(u, 'power')) throw new Oops('Only an admin can give this role.', 403);
  const chapter = role === 'head' ? num(b.chapter) || null : null, subject = role === 'expert' && Object.hasOwn(subjects, b.subject) ? b.subject as string : '';
  if (role === 'head' && !(chapter && await db.one(`SELECT 1 FROM chapters WHERE id=$1`, [chapter]))) throw new Oops('Choose the chapter this head will look after.');
  if (role === 'expert' && !subject) throw new Oops('Choose the subject this expert may answer.');
  const credential = role === 'expert' ? str(b, 'credential') : '', ends = role === 'expert' || strong ? until(str(b, 'until', 10), strong ? 1 : 3) : null;
  if (strong && !ends) throw new Oops('Choose when this role ends. It must be within one year.');
  if (role === 'expert' && (!credential || !ends)) throw new Oops('For an expert, write what you checked and choose an end date within three years.');
  return { role, chapter, subject, credential, ends, reason };
}
/** Writes the role, the log line and the emails. */
export async function give(t: Q, by: Row, who: Row, g: Give) {
  if (by.id === who.id) throw new Oops('You cannot give yourself a role. Ask a colleague.');
  if (await t.one(`SELECT 1 FROM grants WHERE user_id=$1 AND role=$2 AND chapter_id IS NOT DISTINCT FROM $3::int AND subject=$4 AND ended_at IS NULL`, [who.id, g.role, g.chapter, g.subject])) throw new Oops('This person already has that role.');
  await t.q(`INSERT INTO grants(user_id,role,chapter_id,subject,credential,expires_at) VALUES($1,$2,$3,$4,$5,$6)`, [who.id, g.role, g.chapter, g.subject, g.credential, g.ends]);
  await audit(t, by.id, 'gave role', `${roleNames[g.role]} to ${who.name || who.email}`, g.reason);
  await sendEmail(t, who.email, `You now have the role: ${roleNames[g.role]}`, 'Sign in to see your work.', '/team', 'Open my work');
  // The other admins hear about it at once, so a wrong grant is noticed.
  if (strongRoles.includes(g.role)) for (const x of await t.q(`SELECT DISTINCT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='admin' AND u.id<>$1 AND u.id<>$2`, [by.id, who.id])) await sendEmail(t, x.email, `${who.name || who.email} now has the role: ${roleNames[g.role]}`, `Given by ${by.name}. Reason: ${g.reason}\n\nIf this is wrong, remove it now.`, '/office/people', 'Open people and roles');
}
/** For someone who has never signed in. The role starts only when they sign in with this email and accept. */
export async function inviteByEmail(db: Db, u: User, email: string, g: Give) {
  await db.tx(async t => {
    if (await t.one(`SELECT 1 FROM role_asks WHERE kind='invite' AND status='open' AND ends_at>now() AND email=$1 AND role=$2 AND chapter_id IS NOT DISTINCT FROM $3::int AND subject=$4`, [email, g.role, g.chapter, g.subject])) throw new Oops('This person already has an open invitation for that role.');
    await t.q(`INSERT INTO role_asks(kind,email,role,chapter_id,subject,credential,role_ends,why,by_id,ends_at) VALUES('invite',$1,$2,$3,$4,$5,$6,$7,$8,now()+make_interval(days=>$9))`, [email, g.role, g.chapter, g.subject, g.credential, g.ends, g.reason, u.id, inviteDays]);
    await audit(t, u.id, 'invited to role', `${roleNames[g.role]}: ${email}`, g.reason);
    await sendEmail(t, email, `AIPC invites you to be: ${roleNames[g.role]}`, `${u.name || 'The AIPC team'} invites you to join the AIPC team.\n\nSign in with this email address, then accept the invitation. It works for ${inviteDays} days.\n\nIf you did not expect this, you can ignore it.`, '/account/roles', 'See the invitation');
  });
}
const forWhat = (r: Row) => r.chapter ?? subjects[r.subject] ?? '';

/** The invitations and requests shown on the office page "People and roles". */
export async function waitingRoles(db: Q, u: User): Promise<Raw> {
  const l = await db.q(`SELECT r.*,c.name chapter,p.name,p.id person,p.profession,p.district,b.name inviter FROM role_asks r LEFT JOIN chapters c ON c.id=r.chapter_id LEFT JOIN users p ON p.email=r.email LEFT JOIN users b ON b.id=r.by_id WHERE r.status='open' AND r.ends_at>now() ORDER BY r.id`), asks = l.filter(r => r.kind === 'request'), sent = l.filter(r => r.kind === 'invite');
  return h`<h2 id="requests">People who asked for a role</h2>${asks.length ? asks.map(r => h`<article class="card"><p class="by"><b>${r.name || r.email}</b><time>${when(r.created_at)}</time></p><p><span class="tag waiting">${roleNames[r.role]}</span> ${[forWhat(r), r.profession, r.district].filter(Boolean).join(', ')}</p><p data-as-written>${r.why}</p>${r.credential ? h`<p><b>Proof they can show:</b> <span data-as-written>${r.credential}</span></p>` : ''}${r.person === u.id ? h`<p class="fine">This is your own request, so a colleague decides.</p>` : h`<form class="form" method="post" action="/office/roles/${r.id}">${r.role === 'expert' ? h`<div class="grid two2"><label>What you checked<input name="credential" maxlength="200" placeholder="Bar council registration seen"></label><label>Role ends<input type="date" name="until" value="${dateIn(null, 12)}"></label></div>` : ''}<label>Reason<input name="reason" required maxlength="300" placeholder="The person reads this if you say no"></label><div class="row"><button class="btn" name="do" value="yes">Give this role</button><button class="btn line" name="do" value="no">Say no</button></div></form>`}</article>`) : h`<p>Nobody is waiting.</p>`}
<h2>Invitations not accepted yet</h2>${sent.length ? h`<ul class="lines">${sent.map(r => h`<li><span><b>${r.email}</b>: ${[roleNames[r.role], forWhat(r)].filter(Boolean).join(', ')}. By ${r.inviter}, open until ${day(r.ends_at)}</span>${strongRoles.includes(r.role) && !may(u, 'power') ? '' : h`<form method="post" action="/office/roles/${r.id}"><button class="btn line small" name="do" value="cancel">Cancel</button></form>`}</li>`)}</ul>` : h`<p>None.</p>`}`;
}

/** The stages, from a visitor to an admin. Each one is given separately, and none can be bought. */
const stages: { name: string; how: string; can: string[] }[] = [
  { name: 'Visitor', how: 'Nothing to do. No account needed.', can: ['Read every guide, lesson and policy topic', 'Ask a question for free and follow it with a private link', 'See the list of outside help'] },
  { name: 'Signed in', how: 'Sign in with your email. It is free.', can: ['See all your questions in one place', 'Let members see one of your questions, without your name', 'Sign up for events and keep your place in lessons', 'Apply to be a verified member, or ask for a team role'] },
  { name: 'Verified member', how: 'Show proof of your profession. A person checks it. Then pay the membership.', can: ['Read and join member discussions', 'Reply to people who agreed to show their question', 'Find a mentor or become one', 'Send evidence on policy topics, and offer guides or time'] },
  { name: 'Team role', how: 'The office team gives it, or you ask below. Membership is not needed and is not enough.', can: ['Expert: write answers in one subject', 'Second reviewer: check answers before they are sent', 'Chapter head: pass on the questions of one chapter', 'Verification team: check professionals'] },
  { name: 'Strong role', how: 'Only an admin invites you. It ends within a year.', can: ['Office team: content, people, events and complaints', 'Support team: help with stuck questions and accounts', 'Finance team: match payments and ask for refunds', 'Admin: the control room, settings and strong roles'] },
];

export function rolePages(app: App) {
  const mine = async (c: C, error = '') => {
    const u = need(c), [member, l, ch] = await Promise.all([isMember(c.db, u.email), c.db.q(`SELECT r.*,c.name chapter,b.name inviter FROM role_asks r LEFT JOIN chapters c ON c.id=r.chapter_id LEFT JOIN users b ON b.id=r.by_id WHERE r.email=$1 ORDER BY r.id DESC LIMIT 30`, [u.email]), c.db.q(`SELECT id,name FROM chapters WHERE open ORDER BY id`)]);
    const live = (r: Row) => r.status === 'open' && new Date(r.ends_at) > new Date(), invites = l.filter(r => r.kind === 'invite' && live(r)), asks = l.filter(r => r.kind === 'request');
    const got = [true, true, member, u.grants.some(g => !strongRoles.includes(g.role)), u.grants.some(g => strongRoles.includes(g.role))], can = Object.entries(rights).filter(([k]) => may(u, k as any));
    return page(c, { title: 'My access', area: 'account', error, status: error ? 400 : 200, body: h`<h1>My access</h1><p class="lead">What you can do here now, and how to reach the next stage.</p>
${invites.map(r => h`<section class="call calm"><div><h2>You are invited to be: ${roleNames[r.role]}</h2><p>${[forWhat(r), `from ${r.inviter}`, `open until ${day(r.ends_at)}`].filter(Boolean).join(', ')}.${r.role_ends ? ` The role ends on ${day(r.role_ends)}.` : ''}</p></div><form method="post" action="/account/roles/${r.id}"><button class="btn" name="do" value="yes">Accept</button> <button class="btn line" name="do" value="no">No, thank you</button></form></section>`)}
<ol class="ladder">${stages.map((s, i) => h`<li class="card${got[i] ? ' got' : ''}"><div class="qrow"><h2>${s.name}</h2><span class="tag ${got[i] ? 'solved' : 'new'}">${got[i] ? 'You have this' : 'Not yet'}</span></div><ul>${s.can.map(x => h`<li>${x}</li>`)}</ul>${got[i] ? '' : h`<p><b>How to get it:</b> ${s.how}</p>`}${i === 2 && !member ? h`<p><a class="btn line" href="/account/verification">Apply to be a member</a></p>` : ''}</li>`)}</ol>
${u.grants.length ? h`<h2>My roles</h2><ul class="lines">${u.grants.map(g => h`<li><span><b>${roleNames[g.role]}</b>${forWhat(g) ? `, ${forWhat(g)}` : ''}</span><span>${g.expires_at ? `Until ${day(g.expires_at)}` : 'No end date'}</span></li>`)}</ul><details class="card"><summary><b>Everything my roles let me do</b></summary><ul class="prose">${can.map(([, r]) => h`<li>${r[1]}</li>`)}</ul></details><p class="note">Admins can see the work you finish, how long it takes and what you do on this site as part of the team.</p>` : ''}
${asks.length ? h`<h2>What I asked for</h2><ul class="lines">${asks.map(r => h`<li><span><b>${roleNames[r.role]}</b>${forWhat(r) ? `, ${forWhat(r)}` : ''} <span class="tag">${live(r) ? 'Being read' : ({ accepted: 'Accepted', refused: 'Not this time', cancelled: 'Taken back' } as any)[r.status] ?? 'Ended'}</span>${r.note ? h`<br><span data-as-written>${r.note}</span>` : ''}</span>${live(r) ? h`<form method="post" action="/account/roles/${r.id}"><button class="btn line small" name="do" value="back">Take it back</button></form>` : h`<time>${day(r.created_at)}</time>`}</li>`)}</ul>` : ''}
<form class="card form" method="post"><h2>Ask for a team role</h2><p>A person on the office team reads this and decides. You get an email.</p><div class="grid two2"><label>Role<select name="role" required>${options(Object.fromEntries(askable.map(r => [r, roleNames[r]])), '', 'Choose')}</select></label><label>Subject (for experts)<select name="subject">${options(subjects, '', 'None')}</select></label><label>Chapter (for heads)<select name="chapter">${options(Object.fromEntries(ch.map(k => [k.id, k.name])), '', 'None')}</select></label><label>Proof you can show<input name="credential" maxlength="200" placeholder="Bar council registration"></label></div><label>Why you, and how much time can you give?<textarea name="why" rows="3" required minlength="20" maxlength="600"></textarea></label><button class="btn">Send my request</button></form>` });
  };
  app.get('/account/roles', c => mine(c));
  app.post('/account/roles', async (c, b) => {
    const u = need(c), role = str(b, 'role'), why = str(b, 'why', 600), subject = role === 'expert' && Object.hasOwn(subjects, b.subject) ? b.subject : '', chapter = role === 'head' ? num(b.chapter) || null : null, credential = str(b, 'credential');
    if (!askable.includes(role)) return mine(c, 'Choose one of the roles in the list.');
    if (role === 'expert' && (!subject || !credential)) return mine(c, 'Choose a subject and tell us what proof you can show.');
    if (role === 'head' && !(chapter && await c.db.one(`SELECT 1 FROM chapters WHERE id=$1 AND open`, [chapter]))) return mine(c, 'Choose the chapter you want to look after.');
    if (why.length < 20) return mine(c, 'Tell us a little more about why you want this role.');
    if (u.grants.some(g => g.role === role && (g.subject ?? '') === subject && (g.chapter_id ?? null) === chapter)) return mine(c, 'You already have that role.');
    try {
      await c.db.tx(async t => {
        await t.one(`SELECT id FROM users WHERE id=$1 FOR UPDATE`, [u.id]);
        if ((await t.one(`SELECT count(*)::int n FROM role_asks WHERE email=$1 AND kind='request' AND status='open' AND ends_at>now()`, [u.email]))!.n >= 2) throw new Oops('Two of your requests are still being read. Please wait for a reply.');
        await t.q(`INSERT INTO role_asks(kind,email,role,chapter_id,subject,credential,why,by_id,ends_at) VALUES('request',$1,$2,$3,$4,$5,$6,$7,now()+interval '60 days')`, [u.email, role, chapter, subject, credential, why, u.id]);
        for (const x of await t.q(`SELECT DISTINCT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role IN('office','admin') AND u.id<>$1`, [u.id])) await sendEmail(t, x.email, `Someone asked for the role: ${roleNames[role]}`, `${u.name || 'A person'} asked for this role. Please read it and decide.`, '/office/people#requests', 'Read the request');
      });
    } catch (e) { if (e instanceof Oops) return mine(c, e.message); throw e }
    return back(c, '/account/roles', 'sent');
  });
  app.post('/account/roles/:id', async (c, b, p) => {
    const u = need(c), what = String(b.do);
    if (!['yes', 'no', 'back'].includes(what)) return mine(c, 'Choose one of the buttons.');
    try {
      await c.db.tx(async t => {
        const r = await t.one(`SELECT * FROM role_asks WHERE id=$1 AND email=$2 AND kind=$3 AND status='open' AND ends_at>now() FOR UPDATE`, [num(p.id), u.email, what === 'back' ? 'request' : 'invite']);
        if (!r) throw new Oops('This has ended or was already decided.', 409);
        if (what === 'yes') {
          // The person who invited must still be allowed to give this role.
          const by = await t.one(`SELECT u.*,(SELECT json_agg(g) FROM live_grants g WHERE g.user_id=u.id) grants FROM users u WHERE u.id=$1 AND u.closed_at IS NULL AND u.paused_at IS NULL`, [r.by_id]);
          if (!by || !may({ ...by, grants: by.grants ?? [] } as User, strongRoles.includes(r.role) ? 'power' : 'people')) throw new Oops('The person who invited you can no longer give this role. Ask for a new invitation.', 409);
          if (r.role_ends && new Date(r.role_ends) < new Date()) throw new Oops('This role has already ended. Ask for a new invitation.', 409);
          await give(t, by, u, { role: r.role, chapter: r.chapter_id, subject: r.subject, credential: r.credential, ends: r.role_ends ? new Date(r.role_ends).toISOString() : null, reason: `${r.why} (accepted invitation)` });
        }
        await t.q(`UPDATE role_asks SET status=$2,decided_by=$3,decided_at=now() WHERE id=$1`, [r.id, what === 'yes' ? 'accepted' : what === 'no' ? 'refused' : 'cancelled', u.id]);
      });
    } catch (e) { if (e instanceof Oops) return mine(c, e.message); throw e }
    return back(c, '/account/roles', 'done');
  });
  app.post('/office/roles/:id', async (c, b, p) => {
    const u = need(c, 'people'), what = String(b.do), id = num(p.id), r = await c.db.one(`SELECT * FROM role_asks WHERE id=$1 AND status='open' AND ends_at>now()`, [id]);
    if (!r) throw new Oops('This has ended or was already decided.', 409);
    if (strongRoles.includes(r.role) && !may(u, 'power')) throw new Oops('Only an admin can decide about this role.', 403);
    const end = (t: Q, status: string, note = '') => t.one(`UPDATE role_asks SET status=$2,note=$3,decided_by=$4,decided_at=now() WHERE id=$1 AND status='open' RETURNING id`, [id, status, note, u.id]).then(x => { if (!x) throw new Oops('Someone has already decided this.', 409) });
    if (what === 'cancel' && r.kind === 'invite') await c.db.tx(async t => { await end(t, 'cancelled'); await audit(t, u.id, 'cancelled invitation', `${roleNames[r.role]}: ${r.email}`) });
    else if (r.kind === 'request' && ['yes', 'no'].includes(what)) {
      const who = await c.db.one(`SELECT * FROM users WHERE email=$1 AND closed_at IS NULL`, [r.email]); if (!who) throw new Oops('This account is closed.', 409);
      if (who.id === u.id) throw new Oops('A colleague must decide about your own request.', 403);
      const reason = str(b, 'reason', 300); if (reason.length < 5) throw new Oops('Write the reason. The person reads it if you say no.');
      if (what === 'yes') { const g = await checkGive(c.db, u, { role: r.role, chapter: r.chapter_id, subject: r.subject, credential: b.credential, until: b.until, reason }); await c.db.tx(async t => { await end(t, 'accepted'); await give(t, u, who, g) }) }
      else await c.db.tx(async t => { await end(t, 'refused', reason); await audit(t, u.id, 'refused role', `${roleNames[r.role]} for ${who.name || who.email}`, reason); await sendEmail(t, who.email, `About the role you asked for: ${roleNames[r.role]}`, `We cannot give you this role now.\n\n${reason}`, '/account/roles', 'See my access') });
    } else throw new Oops('Choose one of the buttons.');
    return back(c, '/office/people', 'done');
  });
}
/** A short line for the account dashboard. */
export const invited = async (db: Q, email: string) => (await db.one(`SELECT count(*)::int n FROM role_asks WHERE kind='invite' AND status='open' AND ends_at>now() AND email=$1`, [email]))!.n as number;
