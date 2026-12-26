import { pageOf } from '../email.ts';
import { h, raw, prose, day, when, rupees, plural } from '../html.ts';
import { page, hero, seal, options, back, str, list, need, num, isEmail, safeNext, teamNav, type App, type C } from '../web.ts';
import { randomBytes } from 'node:crypto';
import { config, subjects, languages, professions, rules, states } from '../config.ts';
import { has, sendCode, useCode, startSession, endSession, strengthen, sign, same, type User } from '../auth.ts';
import { checkSecond, lock, matches, newSecret, unlock } from '../second.ts';
import { strongRoles } from '../access.ts';
import { invited } from './roles.ts';
import { leaveMentoring } from './grow.ts';
import { apply, application, membership, pay, proofs } from '../membership.ts';
import { agree, Oops, statusText } from '../questions.ts';
import { claim, waiting } from '../old-members.ts';
import { dropPhoto, readForm, savePhoto, sendPhoto } from '../media.ts';

const flags = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: config.secure };
export async function signIn(c: C, id: number) { await c.db.q(`INSERT INTO signins(user_id) VALUES($1)`, [id]); c.reply.setCookie('aipc_s', await startSession(c.db, id), { ...flags, maxAge: rules.sessionDays * 86400 }) }
const pending = (c: C) => { const [e, n, s] = (c.req.cookies.aipc_p ?? '').split('|'); return e && s && same(s, sign(`pending:${e}|${n}`)) ? { email: decodeURIComponent(e), next: decodeURIComponent(n) } : null };

export function accountPages(app: App) {
  const signin = (c: C, email = '', error = '') => { const next = safeNext(str((c.req.query ?? {}) as any, 'next', 300) || str((c.req.body ?? {}) as any, 'next', 300)); return page(c, { title: 'Sign in', status: error ? 400 : 200, error, body: h`${hero('Sign in', 'We email you a code. You do not need a password.')}<form class="wrap narrow form" method="post" action="/signin"><input type="hidden" name="next" value="${next}"><label>Email<input name="email" type="email" required autocomplete="email" value="${email}"></label><button class="btn">Email me a code</button><p>Email not arriving? <a href="/signin/backup">Use a backup code</a></p><p>New here? Signing in creates your account. Membership is a separate step.</p>${config.demo ? h`<p class="fine">Demo: use the <a href="/role-access">demo guide</a> to sign in as a sample person with one click.</p>` : ''}</form>` }) };
  app.get('/signin', c => c.user ? back(c, '/account') : signin(c));
  app.post('/signin', async (c, b) => {
    const email = str(b, 'email').toLowerCase(), next = safeNext(str(b, 'next', 300));
    if (!isEmail(email)) return signin(c, email, 'Check your email address.');
    await sendCode(c.db, email);
    const v = `${encodeURIComponent(email)}|${encodeURIComponent(next)}`;
    c.reply.setCookie('aipc_p', `${v}|${sign('pending:' + v)}`, { ...flags, maxAge: 1800 });
    return back(c, '/signin/code');
  });
  const code = (c: C, error = '') => { const p = pending(c); if (!p) return back(c, '/signin'); return page(c, { title: 'Enter your code', status: error ? 400 : 200, error, body: h`${hero('Enter your code', `We sent 6 numbers to ${p.email}.`)}<form class="wrap narrow form" method="post"><label>Code<input class="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required autofocus></label><button class="btn">Sign in</button><p>The code works for ${rules.codeMinutes} minutes. AIPC will never call and ask for it.</p></form><form class="wrap narrow" method="post" action="/signin"><input type="hidden" name="email" value="${p.email}"><input type="hidden" name="next" value="${p.next}"><button class="btn line">Send a new code</button> <a href="/signin">Use another email</a>${config.demo ? h`<p class="fine">Demo: your code is in the <a href="/role-access/inbox">test inbox</a>.</p>` : ''}</form>` }) };
  app.get('/signin/code', c => code(c));
  app.post('/signin/code', async (c, b) => {
    const p = pending(c); if (!p) return back(c, '/signin');
    const id = await useCode(c.db, p.email, str(b, 'code', 10).replace(/\D/g, ''));
    if (!id) return code(c, 'That code did not work. Check it, or ask for a new one.');
    if (await c.db.one(`SELECT 1 FROM users WHERE id=$1 AND paused_at IS NOT NULL`, [id])) return code(c, 'This account is paused. You can still ask for help. Write to us on the contact page if you think this is wrong.');
    await signIn(c, id); c.reply.clearCookie('aipc_p', { path: '/' });
    return back(c, p.next || '/account', p.next ? '' : 'welcome');
  });
  // A way in when email is late or lost. Codes are made in the profile, and each works once.
  const spare = (c: C, email = '', error = '') => page(c, { title: 'Use a backup code', status: error ? 400 : 200, error, body: h`${hero('Use a backup code', 'You saved these codes from your profile. Each one works once.')}<form class="wrap narrow form" method="post"><label>Email<input name="email" type="email" required autocomplete="email" value="${email}"></label><label>Backup code<input name="code" required maxlength="20" autocomplete="off"></label><button class="btn">Sign in</button><p>No codes? <a href="/signin">Get a code by email</a>, or <a href="/contact">contact us</a>.</p></form>` });
  app.get('/signin/backup', c => c.user ? back(c, '/account') : spare(c));
  app.post('/signin/backup', async (c, b) => {
    const email = str(b, 'email').toLowerCase(), u = await c.db.one(`SELECT id FROM users WHERE email=$1 AND closed_at IS NULL AND paused_at IS NULL`, [email]);
    const hit = await c.db.one(`UPDATE backup_codes SET used_at=now() WHERE user_id=$1 AND hash=$2 AND used_at IS NULL RETURNING id`, [u?.id ?? 0, sign(`backup:${u?.id}:${str(b, 'code', 20).toLowerCase().replace(/[^a-f0-9]/g, '')}`)]);
    if (!hit) return spare(c, email, 'That email and code did not match, or the code was used before.');
    await signIn(c, u!.id); return back(c, '/account', 'welcome');
  });
  app.post('/account/codes', async c => {
    const u = need(c), codes = Array.from({ length: 8 }, () => randomBytes(6).toString('hex'));
    await c.db.tx(async t => { await t.q(`DELETE FROM backup_codes WHERE user_id=$1`, [u.id]); for (const x of codes) await t.q(`INSERT INTO backup_codes(user_id,hash) VALUES($1,$2)`, [u.id, sign(`backup:${u.id}:${x}`)]) });
    return page(c, { title: 'Backup codes', area: 'account', body: h`<h1>Your backup codes</h1><p class="lead">Write these down or print this page now. We cannot show them again. Any older codes have stopped working.</p><ul class="card codes">${codes.map(x => h`<li>${x.replace(/(.{4})(?=.)/g, '$1 ')}</li>`)}</ul><p>Keep them private. Anyone with a code and your email address can sign in as you.</p><a class="btn" href="/account/profile">I have saved them</a>` });
  });
  // The second step. Admins need it on the live site. Anyone may turn it on.
  const safety = (c: C, u: User, error = '', fresh = '') => {
    const next = safeNext(str((c.req.query ?? {}) as any, 'next', 300) || str((c.req.body ?? {}) as any, 'next', 300)), s = fresh || newSecret(), team = u.grants.some(g => strongRoles.includes(g.role)), code = h`<label>6 numbers from the app<input class="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="${u.second ? 20 : 7}" required></label>`;
    return page(c, { title: 'Sign-in safety', area: 'account', error, status: error ? 400 : 200, body: h`<h1>Sign-in safety</h1>${u.second ? u.strong ? h`<div class="call calm"><div><h2>Your second step is on</h2><p>We ask for it again after 12 hours, before you open the control room.</p></div>${next ? h`<a class="btn" href="${next}">Continue</a>` : ''}</div><form class="card form" method="post" action="/account/safety/off"><h2>Turn it off</h2><p>${team ? 'Your role needs the second step on the live website.' : 'Anyone who can open your email could then sign in as you.'}</p>${code}<button class="btn line">Turn it off</button></form>`
      : h`<p class="lead">Enter the 6 numbers your authenticator app shows for AIPC.</p><form class="card form" method="post"><input type="hidden" name="next" value="${next}">${code}<button class="btn">Continue</button><p class="fine">Lost your phone? Type one of your backup codes instead, or ask another admin.</p></form>`
      : h`<p class="lead">Add a second step, so that your email alone is not enough to sign in to important pages.${team ? ' Your role needs this on the live website.' : ''}</p><ol class="steps"><li><h3>Get an app</h3><p>Install any authenticator app on your phone.</p></li><li><h3>Add AIPC</h3><p>Choose “enter a key” in the app and type the key below. On your phone you can <a href="otpauth://totp/AIPC:${encodeURIComponent(u.email)}?secret=${s}&issuer=AIPC">open it in the app</a>.</p></li><li><h3>Prove it works</h3><p>Type the 6 numbers the app shows.</p></li></ol><form class="card form" method="post"><input type="hidden" name="next" value="${next}"><input type="hidden" name="key" value="${lock(`${u.id}|${Date.now()}|${s}`)}"><p>Your key</p><p class="key">${s.replace(/(.{4})(?=.)/g, '$1 ')}</p>${code}<button class="btn">Turn on the second step</button></form><p>Then <a href="/account/profile">save some backup codes</a>, in case you lose your phone.</p>`}` });
  };
  app.get('/account/safety', c => safety(c, need(c)));
  app.post('/account/safety', async (c, b) => {
    const u = need(c), typed = str(b, 'code', 20), digits = typed.replace(/\D/g, ''), next = safeNext(str(b, 'next', 300)), token = c.req.cookies.aipc_s!;
    if (!u.second) {
      const [id, at, secret] = unlock(str(b, 'key', 400)).split('|');
      if (Number(id) !== u.id || !secret || Date.now() - Number(at) > 36e5) return safety(c, u, 'That page was open too long. Here is a new key.');
      const step = matches(secret, digits);
      if (!step) return safety(c, u, 'Those numbers did not match. Check the key and try again.', secret);
      await c.db.tx(async t => { await t.q(`UPDATE users SET totp=$2, totp_step=$3 WHERE id=$1 AND totp=''`, [u.id, lock(secret), step]); await strengthen(t, token); await t.q(`INSERT INTO audit(actor_id,action,target) VALUES($1,'turned on the second step',$2)`, [u.id, 'account ' + u.id]) });
      return back(c, next || '/account/safety', next ? '' : 'safe');
    }
    const ok = digits.length === 6 && typed.length < 9 ? await checkSecond(c.db, u.id, digits) : !!await c.db.one(`UPDATE backup_codes SET used_at=now() WHERE user_id=$1 AND hash=$2 AND used_at IS NULL RETURNING id`, [u.id, sign(`backup:${u.id}:${typed.toLowerCase().replace(/[^a-f0-9]/g, '')}`)]);
    if (!ok) return safety(c, u, 'That did not work. Wait for the next 6 numbers and try again.');
    await strengthen(c.db, token);
    return back(c, next || '/account/safety', next ? '' : 'welcome');
  });
  app.post('/account/safety/off', async (c, b) => {
    const u = need(c);
    if (!u.strong || !await checkSecond(c.db, u.id, str(b, 'code', 20).replace(/\D/g, ''))) return safety(c, u, 'That did not work. Wait for the next 6 numbers and try again.');
    await c.db.tx(async t => { await t.q(`UPDATE users SET totp='', totp_step=0 WHERE id=$1`, [u.id]); await t.q(`INSERT INTO audit(actor_id,action,target) VALUES($1,'turned off the second step',$2)`, [u.id, 'account ' + u.id]) });
    return back(c, '/account/safety', 'saved');
  });
  app.post('/signout', async c => { if (c.req.cookies.aipc_s) await endSession(c.db, c.req.cookies.aipc_s); c.reply.clearCookie('aipc_s', { path: '/' }); c.reply.clearCookie('aipc_q', { path: '/' }); return back(c, '/', 'out') });

  const myQuestions = (c: C, u: User) => c.db.q(`SELECT q.*, c.name chapter FROM questions q JOIN chapters c ON c.id=q.chapter_id WHERE q.email=$1 ORDER BY q.id DESC`, [u.email]);
  const row = (q: any) => h`<a class="card link qrow" href="/questions/${q.ref}"><div><h3>${q.title}</h3><p>${q.ref}, asked ${day(q.created_at)}. ${q.chapter} team.</p></div><span class="tag ${q.status}">${statusText[q.status]}</span></a>`;
  app.get('/account', async c => {
    const u = need(c), [qs, a, m, mail, asked] = await Promise.all([myQuestions(c, u), application(c.db, u.id), membership(c.db, u.id),
      c.db.q(`SELECT subject, created_at FROM emails WHERE to_email=$1 AND subject NOT LIKE 'Your sign-in code%' ORDER BY id DESC LIMIT 5`, [u.email]), invited(c.db, u.email)]), act = qs.find(q => ['answered', 'waiting'].includes(q.status)), work = teamNav(u);
    return page(c, { title: 'My account', area: 'account', body: h`<h1>Hello${u.name ? ', ' + u.name.split(' ')[0] : ''}</h1>
${asked ? h`<div class="call calm"><div><h2>You are invited to join the team</h2><p>Read what the role is, then accept it or say no.</p></div><a class="btn" href="/account/roles">See the invitation</a></div>` : ''}${act ? h`<div class="call"><div><h2>${act.status === 'answered' ? 'Your answer is ready' : 'We need a reply from you'}</h2><p>${act.title}</p></div><a class="btn" href="/questions/${act.ref}">${act.status === 'answered' ? 'Read the answer' : 'Reply'}</a></div>` : ''}
${work.length ? h`<div class="call calm"><div><h2>You are on the AIPC team</h2><p>${work.map(x => x[1]).join(', ')}</p></div><a class="btn" href="${work[0][0]}">Go to my work</a></div>` : ''}
<div class="grid three"><a class="card link" href="/account/questions"><small>My questions</small><h3>${qs.length ? plural(qs.length, 'question') : 'None yet'}</h3><p>Only you and the people helping you can see them.</p></a><a class="card link" href="/account/verification"><small>Verification</small><h3>${a ? ({ sent: 'Being checked', more: 'Needs more proof', approved: 'Approved', rejected: 'Not approved' } as any)[a.status] : 'Not started'}</h3><p>Show us your profession if you want to join.</p></a><a class="card link" href="/account/membership"><small>Membership</small><h3>${m ? m.status === 'active' ? 'Active' : m.status === 'ended' ? 'Ended' : 'Payment due' : 'Not a member'}</h3><p>${m ? `Until ${day(m.ends_at)}` : 'You can ask for help without joining.'}</p></a></div>
<h2>Recent messages</h2>${mail.length ? h`<ul class="lines">${mail.map(x => h`<li><span>${x.subject}</span><time>${when(x.created_at)}</time></li>`)}</ul>` : h`<p>Nothing yet.</p>`}<p><a href="/account/messages">See all messages</a></p>` });
  });
  app.get('/account/questions', async c => { const u = need(c), qs = await myQuestions(c, u); return page(c, { title: 'My questions', area: 'account', body: h`<h1>My questions</h1>${qs.length ? qs.map(row) : h`<div class="empty"><h2>You have no questions yet</h2><p>Whenever you need guidance, share your concern in your own words.</p><a class="btn" href="/ask">Ask a question</a></div>`}` }) });

  const noteNews = async (c: C, u: User, on: boolean) => {
    if (on === u.news) return;
    if (on) await agree(c.db, u.email, 'AIPC updates', 'Email me AIPC updates.');
    else await c.db.q(`UPDATE consents SET withdrawn_at=now() WHERE email=$1 AND kind='AIPC updates' AND withdrawn_at IS NULL`, [u.email]);
  };
  const profile = (c: C, u: User, error = '') => page(c, { title: 'My profile', area: 'account', error, status: error ? 400 : 200, body: h`<h1>My profile</h1><form class="card form" method="post" action="/account/photo" enctype="multipart/form-data"><div class="me">${u.photo ? h`<img class="face" src="/account/photo" alt="Your photo" width="84" height="84">` : h`<span class="face none" aria-hidden="true">${(u.name || u.email).slice(0, 1).toUpperCase()}</span>`}<div><h2>Photo (optional)</h2><p>${has(u, 'head') ? 'Only you can see it, unless you choose to show it below.' : 'Only you can see it.'}</p></div></div><label>${u.photo ? 'Choose a new photo' : 'Choose a photo'}<input type="file" name="file" accept=".jpg,.jpeg,.png,.webp"><small>JPG, PNG or WebP, up to 10 MB.</small></label>${has(u, 'head') ? h`<label class="tick"><input type="checkbox" name="show" value="1"${u.show_photo ? raw(' checked') : ''}><span>Show my photo on the public leaders and chapter pages.</span></label>` : ''}<div class="row"><button class="btn" name="do" value="save">Save photo</button>${u.photo ? h`<button class="btn line" name="do" value="remove">Remove photo</button>` : ''}</div></form><form class="form card" method="post"><div class="grid two2"><label>Name<input name="name" required maxlength="100" value="${u.name}" autocomplete="name"></label><label>Phone (optional)<input name="phone" maxlength="16" value="${u.phone}" autocomplete="tel"></label><label>State<select name="state">${options(states, u.state, 'Choose')}</select></label><label>District<input name="district" maxlength="60" value="${u.district}"></label><label>Profession<select name="profession">${options(professions, u.profession, 'Choose')}</select></label></div>
<fieldset><legend>Languages I can use</legend><div class="ticks">${languages.map(l => h`<label class="tick"><input type="checkbox" name="languages" value="${l}"${u.languages.includes(l) ? raw(' checked') : ''}><span>${l}</span></label>`)}</div></fieldset><fieldset><legend>Subjects I am interested in</legend><div class="ticks">${Object.entries(subjects).filter(([k]) => k !== 'other').map(([k, l]) => h`<label class="tick"><input type="checkbox" name="interests" value="${k}"${u.interests.includes(k) ? raw(' checked') : ''}><span>${l}</span></label>`)}</div></fieldset><label>About my work (optional)<textarea name="about" rows="3" maxlength="600">${u.about}</textarea></label>
<fieldset><legend>What other members may see</legend><div class="ticks">${[['show_name', 'My name'], ['show_district', 'My district']].map(([k, l]) => h`<label class="tick"><input type="checkbox" name="${k}" value="1"${u[k] ? raw(' checked') : ''}><span>${l}</span></label>`)}</div><p class="fine">Members never see your phone, email or questions.</p></fieldset><label class="tick"><input type="checkbox" name="news" value="1"${u.news ? raw(' checked') : ''}><span>Email me AIPC updates. Your questions are answered either way.</span></label><button class="btn">Save changes</button></form>
<div class="grid two2"><form class="card" method="post" action="/account/codes"><h2>Backup codes</h2><p>Use one to sign in when our email does not reach you.</p><button class="btn line">Make new codes</button></form><div class="card"><h2>My information</h2><p>See what you agreed to, get a copy, or close your account.</p><a class="btn line" href="/account/privacy">Privacy choices</a></div></div>` });
  const privacy = async (c: C, u: User, error = '') => {
    const l = await c.db.q(`SELECT * FROM consents WHERE email=$1 ORDER BY id DESC LIMIT 100`, [u.email]);
    return page(c, { title: 'Privacy choices', area: 'account', error, status: error ? 400 : 200, body: h`<h1>Privacy choices</h1><p class="lead">What you agreed to, and what you can change.</p><h2>What you agreed to</h2>${l.length ? h`<ul class="lines agreed">${l.map(x => h`<li><span><b>${x.kind}${x.ref ? ` (${x.ref})` : ''}</b><br>${x.wording}${x.withdrawn_at ? h`<br><b class="red">You took this back on ${day(x.withdrawn_at)}.</b>` : ''}</span><span class="end"><time>${day(x.given_at)}</time>${!x.withdrawn_at && ['Helping others', 'AIPC updates'].includes(x.kind) ? h`<form method="post" action="/account/privacy/${x.id}/withdraw"><button class="btn line small">Take back</button></form>` : ''}</span></li>`)}</ul>` : h`<p>Nothing yet. We record it here each time you agree to something.</p>`}
<div class="grid two2 gap"><div class="card"><h2>Get a copy</h2><p>Download what we keep about you.</p><a class="btn line" href="/account/download">Download</a></div><div class="card"><h2>Correct something</h2><p>You can change most details yourself. Ask us about anything else.</p><p><a href="/account/profile">Change my profile</a></p><p><a href="/complaints">Ask for a correction</a></p></div></div>
<details class="card"><summary><b>Close my account</b></summary><p>This removes your name, contact details, photo, application, membership and discussion posts. Your questions stay without your name. Complaints stay with our office until they are settled. You cannot undo this.</p><form method="post" action="/account/close" class="form"><label class="tick"><input type="checkbox" name="sure" value="1" required><span>I understand. Close my account.</span></label><button class="btn danger">Close my account</button></form></details>` });
  };
  app.get('/account/privacy', c => privacy(c, need(c)));
  app.post('/account/privacy/:id/withdraw', async (c, _b, p) => {
    const u = need(c);
    await c.db.tx(async t => {
      const x = await t.one(`UPDATE consents SET withdrawn_at=now() WHERE id=$1 AND email=$2 AND withdrawn_at IS NULL AND kind IN('Helping others','AIPC updates') RETURNING *`, [num(p.id), u.email]);
      if (!x) throw new Oops('This choice cannot be changed here.', 404);
      if (x.kind === 'AIPC updates') await t.q(`UPDATE users SET news=false WHERE id=$1`, [u.id]);
      else await t.q(`UPDATE questions SET reuse_ok=false WHERE ref=$1 AND email=$2`, [x.ref, u.email]);
    });
    return back(c, '/account/privacy', 'saved');
  });
  app.get('/account/profile', c => profile(c, need(c)));
  app.post('/account/profile', async (c, b) => {
    const u = need(c), name = str(b, 'name', 100), st = str(b, 'state'), pr = str(b, 'profession');
    if (!name) return profile(c, u, 'Add your name.');
    await c.db.q(`UPDATE users SET name=$2,phone=$3,state=$4,district=$5,profession=$6,languages=$7,about=$8,show_name=$9,show_district=$10,news=$11,interests=$12 WHERE id=$1`, [u.id, name, str(b, 'phone', 16), states.includes(st) ? st : '', str(b, 'district', 60), professions.includes(pr) ? pr : '', list(b, 'languages').filter(x => languages.includes(x)), str(b, 'about', 600), b.show_name === '1', b.show_district === '1', b.news === '1', list(b, 'interests').filter(x => subjects[x])]);
    await noteNews(c, u, b.news === '1');
    return back(c, '/account/profile', 'saved');
  });
  app.get('/account/photo', c => sendPhoto(c.req, c.reply, c.db, need(c).photo));
  app.raw.post('/account/photo', async req => {
    const c = (req as any).ctx as C, u = need(c), { v, file } = await readForm(req), remove = v.do === 'remove';
    if (!remove && !file && !u.photo) return profile(c, u, 'Choose a photo first.');
    let key = remove ? '' : u.photo;
    if (file && !remove) try { key = await savePhoto(c.db, file, 480, true) } catch (e) { if (e instanceof Oops) return profile(c, u, e.message); throw e }
    await c.db.q(`UPDATE users SET photo=$2, show_photo=$3 WHERE id=$1`, [u.id, key, !remove && has(u, 'head') && v.show === '1']);
    if (key !== u.photo) await dropPhoto(c.db, u.photo);
    return back(c, '/account/profile', remove ? 'removed' : 'saved');
  });

  // Everything we emailed this person, in one place. Sign-in codes are left out.
  const mine = `to_email=$1 AND subject NOT LIKE 'Your sign-in code%'`;
  app.get('/account/messages', async c => {
    const u = need(c), l = await c.db.q(`SELECT * FROM emails WHERE ${mine} ORDER BY id DESC LIMIT 100`, [u.email]);
    return page(c, { title: 'Messages', area: 'account', body: h`<h1>Messages</h1><p class="lead">Everything we have emailed you.</p>${u.unread ? h`<form method="post" action="/account/messages/read"><button class="btn line small">Mark all as read</button></form>` : ''}
<div class="mails">${l.length ? l.map(m => h`<details class="card mail"${m.read_at ? '' : raw(' open')}><summary><b>${m.subject}</b><span>${m.read_at ? '' : h`<b class="dot">New</b> `}${when(m.created_at)}</span></summary>${prose(m.body)}${m.link ? h`<form method="post" action="/account/messages/${m.id}/open"><button class="btn">${m.link_label}</button></form>` : ''}</details>`) : h`<div class="empty"><h2>No messages yet</h2><p>Ask a question and our replies appear here.</p></div>`}</div>
<form class="card form" method="post" action="/account/messages/choices"><h2>What we email you</h2><label class="tick"><input type="checkbox" checked disabled><span>Replies to your questions, applications and payments. These always come.</span></label><label class="tick"><input type="checkbox" name="news" value="1"${u.news ? raw(' checked') : ''}><span>AIPC updates and events</span></label><label class="tick"><input type="checkbox" name="whatsapp" value="1"${u.whatsapp ? raw(' checked') : ''}><span>Also tell me on WhatsApp when there is news. The message never says what it is about.${config.demo ? ' In the demo it goes to the test inbox.' : ' This starts when AIPC connects WhatsApp.'}</span></label><button class="btn">Save choices</button></form>` });
  });
  app.post('/account/messages/read', async c => { await c.db.q(`UPDATE emails SET read_at=now() WHERE ${mine} AND read_at IS NULL`, [need(c).email]); return back(c, '/account/messages', 'read') });
  app.post('/account/messages/choices', async (c, b) => { await noteNews(c, need(c), b.news === '1'); const wa = b.whatsapp === '1', me = need(c); if (wa && !/^(\+?91|0)?[6-9]\d{9}$/.test(me.phone.replace(/[\s-]/g, ''))) throw new Oops('Add your phone number to your profile first.'); if (wa !== me.whatsapp) { if (wa) await agree(c.db, me.email, 'WhatsApp notices', 'Also tell me on WhatsApp when there is news.'); else await c.db.q(`UPDATE consents SET withdrawn_at=now() WHERE email=$1 AND kind='WhatsApp notices' AND withdrawn_at IS NULL`, [me.email]) } await c.db.q(`UPDATE users SET news=$2, whatsapp=$3 WHERE id=$1`, [me.id, b.news === '1', wa]); return back(c, '/account/messages', 'saved') });
  app.post('/account/messages/:id/open', async (c, _b, p) => { const m = await c.db.one(`UPDATE emails SET read_at=coalesce(read_at,now()) WHERE ${mine} AND id=$2 RETURNING link`, [need(c).email, num(p.id)]); if (!m) throw new Oops('Message not found.', 404); return back(c, safeNext(pageOf(m.link)) || '/account/messages') });
  app.get('/account/download', async c => {
    const u = need(c), { grants, demo_note, unread, photo, ...me } = u;
    const qs = await c.db.q(`SELECT ref,title,subject,state,district,language,status,created_at,(SELECT json_agg(json_build_object('from',side,'text',body,'at',created_at) ORDER BY id) FROM messages m WHERE m.question_id=q.id) messages FROM questions q WHERE email=$1`, [u.email]);
    c.reply.header('Content-Disposition', 'attachment; filename="my-aipc-information.json"').header('Cache-Control', 'no-store').type('application/json; charset=utf-8');
    return c.reply.send(JSON.stringify({ profile: me, questions: qs, applications: await c.db.q(`SELECT ref,profession,experience,proof,status,note,created_at FROM applications WHERE user_id=$1`, [u.id]), membership: await membership(c.db, u.id), agreed: await c.db.q(`SELECT kind,wording,ref,given_at,withdrawn_at FROM consents WHERE email=$1`, [u.email]), offers: await c.db.q(`SELECT kind,title,body,sources,hours,status,note,created_at FROM offers WHERE user_id=$1`, [u.id]), events: await c.db.q(`SELECT p.title,p.starts_at,s.status,s.needs,s.came FROM signups s JOIN posts p ON p.id=s.post_id WHERE s.user_id=$1`, [u.id]), tickets: await c.db.q(`SELECT ref,kind,topic,body,status,reply,created_at FROM tickets WHERE email=$1`, [u.email]), evidence: await c.db.q(`SELECT p.title,e.body,e.sources,e.interest,e.status,e.created_at FROM evidence e JOIN policies p ON p.id=e.policy_id WHERE e.user_id=$1`, [u.id]), mentoring: { offer: await c.db.one(`SELECT subject,about,places,status FROM mentors WHERE user_id=$1`, [u.id]) ?? null, notes: await c.db.q(`SELECT body,created_at FROM pair_notes WHERE user_id=$1`, [u.id]) }, company: await c.db.q(`SELECT name,reg,website,job,kind,offer,status,created_at FROM companies WHERE user_id=$1`, [u.id]), roleRequests: await c.db.q(`SELECT kind,role,subject,why,status,created_at FROM role_asks WHERE email=$1`, [u.email]), discussions: await c.db.q(`SELECT title,body,open AS public,created_at FROM talks WHERE author_id=$1`, [u.id]), messages: await c.db.q(`SELECT subject,body,created_at FROM emails WHERE to_email=$1 AND subject NOT LIKE 'Your sign-in code%'`, [u.email]) }, null, 2));
  });
  app.post('/account/close', async (c, b) => {
    const u = need(c);
    if (b.sure !== '1') return privacy(c, u, 'Tick the box to close your account.');
    if (u.grants.length) return privacy(c, u, 'You have an AIPC team role. Ask the office team to remove it first.');
    await c.db.tx(async t => {
      // Questions shown to the community before this person had an account go the same way as their other topics.
      await t.q(`UPDATE talks x SET author_id=$1 FROM questions q WHERE q.email=$2 AND x.author_id IS NULL AND x.asker AND (x.question_id=q.id OR x.parent_id=(SELECT id FROM talks p WHERE p.question_id=q.id))`, [u.id, u.email]);
      await t.q(`UPDATE questions SET name='Closed account', email='', phone='', status=CASE WHEN status IN('new','waiting','assigned','review') THEN 'closed' ELSE status END WHERE email=$1`, [u.email]);
      await t.q(`DELETE FROM alerts WHERE user_id=$1`, [u.id]); await t.q(`DELETE FROM signins WHERE user_id=$1`, [u.id]); await t.q(`DELETE FROM offers WHERE user_id=$1`, [u.id]); await t.q(`DELETE FROM parts WHERE user_id=$1 AND status='asked'`, [u.id]);
      // Other members' replies stay. This person's own words go.
      await t.q(`DELETE FROM talks t WHERE author_id=$1 AND NOT EXISTS(SELECT 1 FROM talks r WHERE r.parent_id=t.id OR r.reply_to=t.id)`, [u.id]); await t.q(`DELETE FROM thanks WHERE user_id=$1`, [u.id]); await t.q(`UPDATE talks SET title=CASE WHEN parent_id IS NULL THEN 'Deleted topic' ELSE '' END, body='The author deleted this text.', appeal='', closed_at=now() WHERE author_id=$1`, [u.id]);
      await t.q(`DELETE FROM tickets WHERE email=$1 AND status='closed'`, [u.email]); await leaveMentoring(t, u.id); await t.q(`UPDATE talks SET title='A question that was taken back',question_id=NULL WHERE author_id=$1 AND asker AND parent_id IS NULL`, [u.id]);
      await t.q(`DELETE FROM signups WHERE user_id=$1`, [u.id]); await t.q(`DELETE FROM companies WHERE user_id=$1`, [u.id]); await t.q(`DELETE FROM role_asks WHERE email=$1`, [u.email]); await t.q(`DELETE FROM evidence e USING policies p WHERE p.id=e.policy_id AND e.user_id=$1 AND (e.status<>'shown' OR p.status='open')`, [u.id]);
      await t.q(`DELETE FROM emails WHERE to_email=$1`, [u.email]); await t.q(`DELETE FROM codes WHERE email=$1`, [u.email]);
      await t.q(`DELETE FROM files WHERE key=$1 OR key IN(SELECT file_key FROM applications WHERE user_id=$2)`, [u.photo, u.id]); await t.q(`DELETE FROM consents WHERE email=$1`, [u.email]); await t.q(`DELETE FROM backup_codes WHERE user_id=$1`, [u.id]);
      await t.q(`DELETE FROM applications WHERE user_id=$1`, [u.id]); await t.q(`DELETE FROM memberships WHERE user_id=$1`, [u.id]); await t.q(`DELETE FROM old_members WHERE email=lower($1)`, [u.email]); await t.q(`DELETE FROM sessions WHERE user_id=$1`, [u.id]);
      await t.q(`UPDATE users SET email=NULL,name='Closed account',phone='',state='',district='',profession='',about='',photo='',show_photo=false,languages='{}',interests='{}',news=false,whatsapp=false,show_name=false,handle='',badge=false,totp='',totp_step=0,report='',closed_at=now() WHERE id=$1`, [u.id]);
    });
    c.reply.clearCookie('aipc_s', { path: '/' }); c.reply.clearCookie('aipc_q', { path: '/' });
    return back(c, '/', 'closed');
  });

  const verification = async (c: C, u: User, error = '', v: Record<string, string> = {}) => {
    const a = await application(c.db, u.id), open = !a || ['more', 'rejected'].includes(a.status);
    return page(c, { title: 'Verification', area: 'account', error, status: error ? 400 : 200, body: h`<h1>Show us your profession</h1><p class="lead">A member of our verification team reviews this. There is no charge to apply.</p>
${a ? h`<div class="call ${a.status === 'approved' ? '' : 'calm'}"><div><h2>${({ sent: 'We are checking your document', more: 'We need one more document', approved: `You are approved as: ${a.profession}`, rejected: 'We could not approve this application' } as any)[a.status]}</h2><p>${a.ref}, sent ${day(a.created_at)}.</p>${a.note ? h`<p><b>The team wrote:</b> ${a.note}</p>` : ''}</div>${a.status === 'approved' ? h`<a class="btn" href="/account/membership">Go to membership</a>` : ''}</div>` : ''}
${open ? h`<form class="form card" method="post" enctype="multipart/form-data"><div class="grid two2"><label>Your name<input name="name" required maxlength="100" value="${v.name ?? u.name}"></label><label>Your profession<select name="profession" required>${options(professions, v.profession ?? a?.profession ?? u.profession, 'Choose')}</select></label><label>Years of experience<select name="experience" required>${options(['Less than 2 years', '2 to 5 years', '6 to 10 years', 'More than 10 years'], v.experience ?? a?.experience, 'Choose')}</select></label></div><fieldset><legend>Choose one kind of proof</legend><div class="grid three">${Object.entries(proofs).map(([k, [l, d]]) => h`<label class="pick"><input type="radio" name="proof" value="${k}" required${(v.proof ?? a?.proof) === k ? raw(' checked') : ''}><span><b>${l}</b>${d}</span></label>`)}</div></fieldset>${a?.status === 'rejected' ? h`<label>Do you think our decision was wrong? Tell us why (optional)<textarea name="appeal" rows="3" maxlength="1000">${v.appeal ?? ''}</textarea><small>This makes it an appeal. A different person reads it and decides.</small></label>` : ''}<label>Your document<input type="file" name="file"${config.demo ? '' : raw(' required')} accept=".pdf,.jpg,.jpeg,.png"><small>PDF, JPG or PNG, up to 10 MB. Please do not upload Aadhaar.${config.demo ? ' In this demo, use a sample file only.' : ''}</small></label><label class="tick"><input type="checkbox" name="agree" value="1" required><span>AIPC may use this document to check my profession, and what I have told you is true.</span></label><button class="btn">Send for checking</button></form>` : ''}<p class="fine">Only the verification team can open your document. We record each time it is opened, and delete it after the final decision.</p>` });
  };
  app.get('/account/verification', c => verification(c, need(c)));
  app.raw.post('/account/verification', async req => {
    const c = (req as any).ctx as C, u = need(c);
    let v: Record<string, string> = {}, file: Buffer | null = null, fileName = '';
    try { ({ v, file, fileName } = await readForm(req)) } catch (e) { if (e instanceof Oops) return verification(c, u, e.message); throw e }
    const name = str(v, 'name', 100);
    if (!name || !professions.includes(v.profession) || !v.experience || !proofs[v.proof] || (!file?.length && v.proof !== 'digilocker') || v.agree !== '1') return verification(c, u, 'Please fill in every part, add your document and tick the box.', v);
    try { await c.db.q(`UPDATE users SET name=$2 WHERE id=$1`, [u.id, name]); await apply(c.db, { ...u, name }, { profession: v.profession, experience: str(v, 'experience', 40), proof: v.proof, fileName, file: file ?? Buffer.alloc(0), appeal: str(v, 'appeal', 1000) }) }
    catch (e) { if (e instanceof Oops) return verification(c, u, e.message, v); throw e }
    return back(c, '/account/verification', 'sent');
  });

  const member = async (c: C, u: User, error = '') => {
    const [m, a, was] = await Promise.all([membership(c.db, u.id), application(c.db, u.id), waiting(c.db, u)]);
    const plans = h`<fieldset><legend>How would you like to pay?</legend><div class="grid two2">${Object.entries(rules.plans).map(([k, p], i) => h`<label class="pick"><input type="radio" name="plan" value="${k}"${i ? '' : raw(' checked')}><span><b>${p.label}: ${rupees(p.amount)}</b>${p.parts === 1 ? 'Nothing more to pay for two years' : `${p.parts} payments`}</span></label>`)}</div></fieldset><label class="tick"><input type="checkbox" name="terms" value="1" required><span>I have read the <a href="/terms">membership terms</a>.</span></label>`, closed = h`<div class="empty"><h2>Payments are not open yet</h2><p>We will email you when they are. Your approval is safe.</p></div>`;
    const test = h`<fieldset><legend>Test payment</legend><div class="ticks"><label class="tick"><input type="radio" name="outcome" value="works" checked><span>Payment works</span></label><label class="tick"><input type="radio" name="outcome" value="fails"><span>Payment fails</span></label></div><p class="fine">This is a demo. No money will be taken.</p></fieldset>`;
    const body = m ? h`<h1>Your membership</h1><div class="mcard">${seal()}<div><small>All India Professionals’ Congress</small><b>${u.name}</b><span>${[m.plan === 'old' && a?.status !== 'approved' ? 'Member' : 'Verified member', a?.profession ?? u.profession].filter(Boolean).join(', ')}</span></div><dl><div><dt>Number</dt><dd>${m.number}</dd></div><div><dt>Valid until</dt><dd>${day(m.ends_at)}</dd></div><div><dt>Status</dt><dd>${m.status === 'active' ? 'Active' : m.status === 'ended' ? 'Ended' : 'Payment due'}</dd></div></dl></div>
<h2>Payments</h2>${m.history.length ? '' : h`<p>This membership came from the old member list, so no payment is shown here.</p>`}<div class="scroll"${m.history.length ? '' : raw(' hidden')}><table><thead><tr><th>Part</th><th>Amount</th><th>Due</th><th>Paid</th></tr></thead><tbody>${m.history.map((p: any) => h`<tr><td>${p.part} of ${m.history.filter((x: any) => x.term === p.term).length}${m.term > 1 ? `, term ${p.term}` : ''}</td><td>${rupees(p.amount)}</td><td>${day(p.due_at)}</td><td>${p.paid_at ? h`${day(p.paid_at)}<br><small>Test receipt ${p.receipt}</small>` : 'Not yet'}</td></tr>`)}</tbody></table></div>${m.next ? h`<form class="form card" method="post"><h3>Pay part ${m.next.part}: ${rupees(m.next.amount)}</h3><input type="hidden" name="part" value="${m.next.part}">${test}<button class="btn">Make a test payment</button><p class="fine">We never take later payments on our own. You decide.</p></form>` : m.canRenew && a?.status !== 'approved' ? h`<div class="card"><h2>Renew your membership</h2><p>We need to check your profession once before you renew.</p><a class="btn" href="/account/verification">Show my profession</a></div>` : m.canRenew ? h`<form class="form card" method="post"><h2>Renew for two more years</h2><p>Your new term starts ${new Date(m.ends_at) > new Date() ? `when this one ends, on ${day(m.ends_at)}` : 'today'}.</p><input type="hidden" name="part" value="1">${plans}${test}<button class="btn">Renew with a test payment</button></form>` : m.plan === 'old' && !m.history.length ? h`<p>You can renew in the last 60 days.</p>` : h`<p>Everything is paid. It does not renew by itself. You can renew in the last 60 days.</p>`}
<h2>What you can do now</h2><ul class="prose"><li>Ask as many follow-ups as you need on your questions.</li><li>Take part in <a href="/members">member discussions</a>.</li><li>Being a member does not make you an expert, an office holder or a member of the Congress party.</li></ul>`
      : a?.status === 'approved' ? h`<h1>You are approved</h1><p class="lead">Choose how to pay. Every choice adds up to {fee} for two years.</p>${config.demo ? '' : closed}<form${config.demo ? '' : raw(' hidden')} class="form card" method="post"><input type="hidden" name="part" value="1">${plans}${test}<button class="btn">Make a test payment</button><p class="fine">This is not a donation. It does not make you a member of the Congress party.</p></form>`
      : h`<h1>You are not a member yet</h1><p class="lead">You can read guides and ask for help without joining. To join, show us your profession first. You pay only after we approve you.</p><a class="btn" href="/account/verification">${a ? 'See your application' : 'Start applying'}</a> <a class="btn line" href="/join">What members get</a>`;
    const found = was && !m ? h`<form class="card form" method="post" action="/account/membership/old"><h2>We found your old membership</h2><p>Number <b>${was.number}</b>, valid until ${day(was.ends)}. It is on the member list AIPC had before this website.</p><label class="tick"><input type="checkbox" name="mine" value="1" required><span>This membership is mine, and I have read the <a href="/terms">membership terms</a>.</span></label><button class="btn">Use my old membership</button></form>` : '';
    return page(c, { title: 'Membership', area: 'account', error, status: error ? 400 : 200, body: h`${found}${body}` });
  };
  app.post('/account/membership/old', async (c, b) => { const u = need(c); if (b.mine !== '1') return member(c, u, 'Tick the box to say it is yours.'); try { await claim(c.db, u) } catch (e) { if (e instanceof Oops) return member(c, u, e.message); throw e } return back(c, '/account/membership', 'done') });
  app.get('/account/membership', c => member(c, need(c)));
  app.post('/account/membership', async (c, b) => { const u = need(c); try { await pay(c.db, u, str(b, 'plan'), str(b, 'outcome'), num(b.part), b.terms === '1') } catch (e) { if (e instanceof Oops) return member(c, u, e.message); throw e } return back(c, '/account/membership', 'done') });
}
