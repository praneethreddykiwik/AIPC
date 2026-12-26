import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { h, raw, rupees, type Raw } from './html.ts';
import { inTelugu, translator, type T } from './i18n.ts';
import { config, rules } from './config.ts';
import type { User } from './auth.ts';
import { guarded, may, type Right } from './access.ts';
import type { Db } from './db.ts';
import { Oops } from './questions.ts';

export type C = { req: FastifyRequest; reply: FastifyReply; db: Db; user: User | null; lang: string; t: T; path: string };
type Handler = (c: C, body: Record<string, any>, p: Record<string, string>) => unknown;
export type App = { get(url: string, fn: Handler): void; post(url: string, fn: Handler): void; raw: FastifyInstance };

/** The address of a file in public/. It changes when the file changes, so browsers can keep the file and still never show an old one. */
export const asset = (f: string) => { try { const s = statSync(join(config.root, 'public', f)); return `/static/${f}?v=${s.size.toString(36)}${Math.round(s.mtimeMs).toString(36)}` } catch { return '/static/' + f } };

export const seal = (cls = '') => h`<svg class="${cls}" aria-hidden="true" viewBox="0 0 100 100"><use href="${asset('logo.svg')}#seal" width="100" height="100"/></svg>`;
/** AIPC's own accounts and address, as shown on profcongress.in in December 2026. */
export const contact = { phone: '011 2301 2474', tel: '+911123012474', email: 'info@profcongress.com', address: 'AICC HQ, Indira Bhawan, 9A Kotla Marg, New Delhi 110002' };
export const accounts: [string, string, string][] = [['Facebook', 'https://www.facebook.com/ProfCong/', 'M14 8h3V4h-3c-3 0-4.500 1.800-4.500 4.500V11H7v4h2.500v6h4v-6h3l.7-4h-3.700V9c0-.7.300-1 .5-1z'], ['X', 'https://x.com/profcong', 'M4 4h4.500l4 5.600L17.300 4H20l-6.200 7.300L20.500 20H16l-4.400-6-5 6H4l6.500-7.700z'], ['Instagram', 'https://www.instagram.com/profcongress', 'M8 3h8a5 5 0 015 5v8a5 5 0 01-5 5H8a5 5 0 01-5-5V8a5 5 0 015-5zm0 2a3 3 0 00-3 3v8a3 3 0 003 3h8a3 3 0 003-3V8a3 3 0 00-3-3zm4 2.800a4.200 4.200 0 110 8.400 4.200 4.200 0 010-8.400zm0 2a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400zM17 6a1 1 0 110 2 1 1 0 010-2z'], ['LinkedIn', 'https://in.linkedin.com/company/all-india-professionals-congress', 'M4 9h4v11H4zM6 3.500a2.200 2.200 0 110 4.400 2.200 2.200 0 010-4.400zM10 9h3.800v1.600c.6-1 1.800-1.900 3.500-1.900 3 0 3.700 2 3.700 4.800V20h-4v-5.700c0-1.300-.3-2.300-1.500-2.300s-1.500 1-1.500 2.300V20h-4z']];
/** The logo in white on its own brand colour (see .lg in site.css). */
export const logo = (n: string, d: string) => h`<svg class="lg ${n.toLowerCase()}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${d}"/></svg>`;
export const social = () => h`${accounts.map(([n, u, d]) => h`<a class="soc" href="${u}" target="_blank" rel="noopener noreferrer" aria-label="${n}">${logo(n, d)}</a>`)}`;
const line = (d: string) => h`<svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
/** The phone number and email, each with a small icon. */
const reach = (cls = '') => [h`<a class="${cls}ct" href="tel:${contact.tel}">${line('M6 3h3.500l1.700 4.500-2.200 1.600a12 12 0 005.900 5.900l1.600-2.200L21 14.500V18a3 3 0 01-3 3A15 15 0 013 6a3 3 0 013-3z')}<span>${contact.phone}</span></a>`, h`<a class="${cls}ct" href="mailto:${contact.email}">${line('M3 5.500h18v13H3zM3.500 6.500L12 13l8.500-6.500')}<span>${contact.email}</span></a>`];
export const mark = (w: number, x: number) => h`<svg viewBox="0 0 ${w} ${x}" width="${w}" height="${x}" aria-hidden="true"><use href="${asset('logo.svg')}#mark" width="${w}" height="${x}"/></svg>`;

/** Trimmed text from a form, with a length limit. */
export const str = (b: Record<string, any>, k: string, max = 200) => (typeof b?.[k] === 'string' ? b[k] : '').replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);
export const list = (b: Record<string, any>, k: string): string[] => ([] as any[]).concat(b?.[k] ?? []).filter(x => typeof x === 'string');
export const num = (v: unknown) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 && n < 2 ** 31 ? n : 0 };
export const isEmail = (s: string) => s.length <= 200 && /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[a-z0-9-]{2,}$/i.test(s);
/** Only paths on this site, so a link cannot send someone elsewhere after sign-in. */
export const safeNext = (s: string) => /^\/(?![/\\])[\w\-./?=&%]*$/.test(s) ? s : '';

/** Links for the work area. A line without an address is a heading. */
export function teamMenu(u: User): [string, string][] {
  const all: [string, [Right, string, string][]][] = [
    ['Organisation', [['overview', '/chairman', 'Whole organisation'], ['overview', '/chairman/team', 'Every person'], ['overview', '/chairman/members', 'Member progress']]],
    ['Control room', [['threads', '/admin', 'Overview'], ['threads', '/admin/threads', 'Message threads'], ['threads', '/admin/work', 'Team workload'], ['accounts', '/admin/accounts', 'Accounts'], ['watch', '/admin/responses', 'How the team responds'], ['watch', '/admin/members', 'Members'], ['mail', '/admin/mail', 'Emails'], ['openings', '/admin/openings', 'Opened questions'], ['settings', '/admin/settings', 'Settings and pauses'], ['health', '/admin/health', 'Health and costs'], ['oldmembers', '/admin/old-members', 'Old members']]],
    ['Questions', [['inbox', '/team/inbox', 'Question inbox'], ['inbox', '/team/similar', 'Similar questions'], ['answer', '/team/answers', 'My answers'], ['review', '/team/review', 'Second review'], ['complaints', '/office/complaints', 'Complaints'], ['tickets', '/office/tickets', 'Support tickets']]],
    ['Members', [['verify', '/team/verify', 'Verification desk'], ['moderate', '/office/talks', 'Discussion desk'], ['content', '/office/offers', 'Offers from members'], ['mentors', '/office/mentors', 'Mentors']]],
    ['Website', [['content', '/office/content', 'Guides and updates'], ['pages', '/office/media', 'Photos and videos'], ['pages', '/office/pages', 'Site pages'], ['lessons', '/office/lessons', 'Lessons']]],
    ['Events and network', [['events', '/office/events', 'Event sign-ups'], ['policy', '/office/policy', 'Policy desk'], ['providers', '/office/providers', 'Outside help list'], ['companies', '/office/companies', 'Companies']]],
    ['People', [['people', '/office/people', 'People and roles'], ['people', '/office/access', 'Who can do what'], ['people', '/office/experts', 'Expert approvals'], ['chapters', '/office/chapters', 'Chapters']]],
    ['Records', [['reports', '/team/reports', 'Activity reports'], ['national', '/team/national', 'National results'], ['refunds', '/office/finance', 'Finance desk'], ['log', '/office/activity', 'Activity log']]],
  ];
  const l = all.map(([k, v]) => [k, v.filter(x => may(u, x[0])).map(x => [x[1], x[2]])] as [string, [string, string][]]).filter(x => x[1].length);
  return l.flatMap(([k, v]) => [...(l.length > 2 ? [['', k] as [string, string]] : []), ...v]);
}
export const teamNav = (u: User) => teamMenu(u).filter(x => x[0]);
const accountNav: [string, string][] = [['/account', 'Dashboard'], ['/profile', 'My role'], ['/account/roles', 'My access'], ['/account/questions', 'My questions'], ['/account/messages', 'Messages'], ['/account/profile', 'Profile'], ['/account/verification', 'Verification'], ['/account/membership', 'Membership'], ['/community', 'Community'], ['/members', 'Members’ discussions'], ['/mentors', 'Mentoring'], ['/account/events', 'My events'], ['/account/contributions', 'My contributions'], ['/account/safety', 'Sign-in safety'], ['/account/privacy', 'Privacy choices']];
const flashes: Record<string, string> = { saved: 'Saved.', invited: 'We emailed an invitation. The role starts when the person accepts it.', sent: 'Sent.', done: 'Done.', welcome: 'You are signed in.', out: 'You are signed out.', delegated: 'Passed to the expert. They have an email.', reviewsent: 'Sent for review. The visitor will not see it until a second person approves it.', approved: 'Approved. The visitor has an email with a private link.', back: 'Sent back.', decided: 'Decision saved. The applicant has an email.', closed: 'Your account is closed.', published: 'Published.', removed: 'Removed.', read: 'Marked as read.', waiting: 'Sent for approval. A colleague must approve it before it goes live.', opened: 'Opened for one hour. We recorded your reason.', safe: 'The second step is on.', posted: 'Your conversation is live. We will email you when someone replies.', reported: 'Thank you. The office team will look at it.' };

type Page = { title: string; body: Raw; cls?: string; status?: number; area?: 'team' | 'account'; scripts?: string[]; error?: string };
/** Lists of cards use h3. When no h2 comes first, screen readers get a hidden one, so no level is skipped. */
const inOrder = (s: string) => s.replace(/<\/h1>(?=(?:(?!<h2)[\s\S])*?<h3)/, '</h1><h2 class="vh">List</h2>');
/** Examples keep a [Sample] mark in the database, so they stay out of the real site. Demo pages do not print it: the notice at the top says it once. Form values keep it. */
const unmarked = (s: string) => config.demo ? s.replace(/(<textarea\b[\s\S]*?<\/textarea>|<[^>]+>)|\[(?:Sample|నమూనా)\]\s*/g, (_m, tag) => tag ?? '') : s;
export function page(c: C, p: Page) {
  const { t, user, path } = c, cur = (u: string) => path === u || (u !== '/' && u !== '/account' && u !== '/admin' && u !== '/chairman' && path.startsWith(u + '/')) ? raw(' aria-current="page"') : '';
  const nav: [string, string][] = [['/about', 'About'], ['/story', 'Our story'], ['/chapters', 'Chapters'], ['/community', 'Community'], ['/updates', 'Updates'], ['/leaders', 'Leaders'], ['/gallery', 'Gallery'], ['/contact', 'Contact us']];
  const team = user ? teamNav(user) : [], side = p.area === 'team' ? [...(user!.grants.some(g => g.role === 'chairman') ? [] : [['/profile', 'My role'] as [string, string]]), ...teamMenu(user!)] : p.area === 'account' ? accountNav : [];
  const flash = flashes[String((c.req.query as any)?.ok ?? '')];
  const notes = h`${flash ? h`<p class="note good" role="status">${flash}</p>` : ''}${p.error ? h`<p class="note bad" role="alert">${p.error}</p>` : ''}`;
  const out = h`<!doctype html><html lang="${c.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${p.title}${p.title.includes('AIPC') ? '' : ' | AIPC'}</title><meta name="description" content="Professional guidance for everyone in India. Part of the Indian National Congress.">${config.demo ? raw('<meta name="robots" content="noindex">') : ''}
<meta name="theme-color" content="#214D3D"><link rel="icon" href="${asset('icon.svg')}"><link rel="preload" href="/static/fonts/eb-garamond-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>${p.cls === 'home' ? h`<script src="${asset('open.js')}" data-logo="${asset('logo.svg')}"></script>` : ''}<link rel="stylesheet" href="${asset('site.css')}"><script src="${asset('site.js')}" defer></script>${(p.scripts ?? []).map(s => h`<script src="${asset(s)}" defer></script>`)}</head>
<body class="${p.cls ?? ''}" data-p="${path.split('/')[1]}">${p.cls === 'home' ? h`<div class="splash" aria-hidden="true"><span>${seal()}</span></div>` : ''}<a class="skip" href="#main">Skip to content</a>
<div class="util" role="region" aria-label="${t('Quick links')}"><div class="wrap"><div class="reach">${social()}${reach('xs ')}</div>
<div>${team.length ? h`<a href="/profile"${p.area === 'team' ? raw(' aria-current="page"') : ''}>${t('My work')}</a>` : ''}${user ? h`<a href="/account"${p.area === 'account' ? raw(' aria-current="page"') : ''}>${t('My account')}${user.unread ? h` <b class="dot">${user.unread}<span class="vh"> new messages</span></b>` : ''}</a>` : h`<a href="/signin"${cur('/signin')}>${t('Sign in')}</a>`}${config.demo ? h`<a class="ra" href="/role-access"${cur('/role-access')}>Role access</a>` : ''}<form method="post" action="/language"><input type="hidden" name="back" value="${path}"><button class="lang" data-as-written name="to" value="${c.lang === 'te' ? 'en' : 'te'}" lang="${c.lang === 'te' ? 'en' : 'te'}">${c.lang === 'te' ? 'English' : 'తెలుగు'}</button></form></div></div></div>
<header class="top"><div class="wrap"><a class="brand" href="/" aria-label="AIPC, All India Professionals’ Congress">${seal()}<span><small>All India</small>Professionals’ Congress</span></a>
<nav id="nav" aria-label="Main">${nav.map(([u, l]) => h`<a href="${u}"${cur(u)}>${t(l)}</a>`)}<a class="only-m" href="/ask">${t('Ask a question')}</a><a class="only-m" href="/join">${t('Become a member')}</a><a class="only-m" href="/donate">${t('Donate')}</a>${config.demo ? h`<a class="only-p" href="/role-access"${cur('/role-access')}>Role access</a>` : ''}</nav><div class="acts"><a class="seek" href="/search"${cur('/search')} aria-label="${t('Search')}"><svg viewBox="0 0 24 24" width="22" aria-hidden="true"><circle cx="10" cy="10" r="6.500" fill="none" stroke="currentColor" stroke-width="1.800"/><path d="M15 15l6 6" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></svg></a><a class="btn" href="/ask">${t('Ask a question')}</a><a class="btn gold" href="/join">${t('Become a member')}</a><a class="btn line" href="/donate">${t('Donate')}</a></div><button class="menu-btn" aria-expanded="false" aria-controls="nav">${t('Menu')}</button></div></header>
<main id="main">${side.length ? h`<div class="work"><nav class="side" aria-label="${p.area === 'team' ? 'My work' : 'My account'}">${side.map(([u, l]) => !u ? h`<b>${l}</b>` : h`<a href="${u}"${cur(u)}>${l}${u === '/account/messages' && user?.unread ? h` <b class="dot">${user.unread} new</b>` : ''}</a>`)}<form method="post" action="/signout"><button>Sign out</button></form></nav><div class="pane">${notes}${p.body}</div></div>` : h`${notes.s ? h`<div class="wrap">${notes}</div>` : ''}${p.body}`}</main>
<footer class="foot"><div class="wrap"><div class="fcols"><div><div class="fb">${seal()}<b>All India Professionals’ Congress</b></div><p>${t('Professional guidance for everyone in India.')}</p><p class="reach">${social()}</p><p class="cts">${reach()}</p></div>
${([['Get help', [['/ask', 'Ask a question'], ['/community', 'Community'], ['/help', 'Read a guide'], ['/schemes', 'Government schemes'], ['/outside-help', 'Outside help'], ['/chapters', 'Chapters'], ['/contact', 'Contact us'], ['/support', 'Website support'], ['/complaints', 'Complaints']]], ['About', [['/about', 'About'], ['/story', 'Our story'], ['/leaders', 'Leaders'], ['/updates', 'Updates'], ['/gallery', 'Photos and videos'], ['/professions', 'Professions'], ['/policy', 'Policy topics'], ['/learn', 'Learning hub'], ['/companies', 'Support from companies'], ['/join', 'Become a member'], ['/donate', 'Donate']]], ['Your safety', [['/respect', 'Safe and respectful'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/accessibility', 'Accessibility'], ['/credits', 'Photo credits']]]] as [string, [string, string][]][]).map(([n, l]) => h`<div><h2>${t(n)}</h2><ul>${l.map(([u, x]) => h`<li><a href="${u}">${t(x)}</a></li>`)}</ul></div>`)}</div><p class="fend">${t('AIPC is part of the Indian National Congress. It is not a government service. The guidance you receive never depends on a donation or political support.')}</p></div>${config.demo ? h`<div class="wrap demo" role="note">Demo. Not the official AIPC website. Team members marked as demo, questions, conversations, offers and payments are fictional. <a href="/role-access/inbox">Test inbox</a></div>` : ''}</footer>${path === '/support' ? '' : h`<script src="${asset('support.js')}" defer></script><aside aria-label="${t('Website support')}"><a class="helpb" href="/support"><svg viewBox="0 0 24 24" width="22" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12.500h5" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round"/></svg><span>${t('Get help')}</span></a></aside>`}</body></html>`;
  return c.reply.code(p.status ?? 200).type('text/html; charset=utf-8').header('Cache-Control', user || p.area || path.startsWith('/questions') ? 'no-store' : 'no-cache').send(unmarked(c.lang === 'te' ? inTelugu(inOrder(out.s)) : inOrder(out.s)).replaceAll('{fee}', rupees(rules.fee)));
}

/** The banner at the top of ordinary pages. site.css picks its painting from the page's address. */
export const hero = (title: string, text = '', extra: Raw | string = '') => h`<section class="hero"><div class="wrap"><h1>${title}</h1>${text ? h`<p>${text}</p>` : ''}${extra}</div></section>`;
export const options = (o: Record<string, string> | string[], v = '', first = '') => h`${first ? h`<option value="">${first}</option>` : ''}${(Array.isArray(o) ? o.map(x => [x, x]) : Object.entries(o)).map(([k, l]) => h`<option value="${k}"${k === v ? raw(' selected') : ''}>${l}</option>`)}`;
export const back = (c: C, url: string, ok = '') => c.reply.redirect(ok ? url + (url.includes('?') ? '&' : '?') + 'ok=' + ok : url, 303);
/** Stops here unless the person is signed in and holds one of these rights (see access.ts). */
export function need(c: C, ...l: Right[]): User {
  const u = c.user;
  if (!u) throw new Oops('signin', 401);
  const mine = l.filter(r => may(u, r));
  if (l.length && !mine.length) throw new Oops('Your account does not have this role.', 403);
  // In the demo the second step is asked only of people who set it up.
  if (mine.length && mine.every(r => guarded.includes(r)) && !u.strong && (u.second || !config.demo)) throw new Oops('second step', 428);
  return u;
}
