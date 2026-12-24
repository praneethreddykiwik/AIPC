import { h, raw, day, when, type Raw } from './html.ts';
import type { Row } from './db.ts';
import type { T } from './i18n.ts';
import { seal } from './web.ts';
import { chairPhoto, short } from './sections.ts';

/* Line icons, drawn on a 32 grid. */
const paths: Record<string, string> = {
  ask: 'M5 7h22v15H15l-6 5v-5H5zM11 13h10M11 17h6', guide: 'M16 8c-3-2-7-2-11-1v18c4-1 8-1 11 1 3-2 7-2 11-1V7c-4-1-8-1-11 1zM16 8v18', chapters: 'M16 28s9-8.500 9-15a9 9 0 10-18 0c0 6.500 9 15 9 15zM16 16.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7z',
  leaders: 'M11.500 14a4 4 0 100-8 4 4 0 000 8zM4 26c0-5 3-8 7.500-8s7.500 3 7.500 8M21 14a3.500 3.500 0 100-7M22 18c3.500 0 6 2.700 6 7', updates: 'M6 8h20v18H6zM6 13h20M11 5v5M21 5v5M11 18h4M11 22h9', join: 'M16 4l9 4v7c0 6-4 10.500-9 13-5-2.500-9-7-9-13V8zM12 16l3 3 6-6',
  home: 'M5 15L16 6l11 9M8 13v13h16V13M13 26v-7h6v7', shop: 'M6 13v13h20V13M4 13l3-7h18l3 7a4 4 0 01-8 0 4 4 0 01-8 0 4 4 0 01-8 0zM13 26v-6h6v6', office: 'M5 11h22v14H5zM12 11V7h8v4M5 17h22M15 17v3h2v-3', accounts: 'M8 5h16v22l-3-2-2.500 2-2.500-2-2.500 2-2.500-2-3 2zM12 10h8M12 14h8M13 10c5 0 5 8 0 8l5 4',
  phone: 'M10 4h12v24H10zM10 23h12M16 10v5M16 18.500v.1', school: 'M3 13l13-6 13 6-13 6zM9 16v7c4 3 10 3 14 0v-7M29 13v8', clinic: 'M6 10h20v16H6zM12 10V6h8v4M16 14v8M12 18h8', site: 'M6 27V9l12-4v22M18 12h8v15M4 27h24M10 13h4M10 18h4M10 23h4',
};
export const icon = (n: string) => h`<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="${paths[n]}"/></svg>`;
const kick = (s: string) => h`<p class="kick">${s}</p>`;

/** A jaali: the pierced stone screen of eight-pointed stars, as a repeating line pattern. */
const jaali = (id: string, size = 48) => raw(`<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse" viewBox="0 0 48 48"><path fill="none" stroke="currentColor" stroke-width="1.300" d="M24 4l6 9.500L41 11l-2.500 10L48 24l-9.500 3L41 37l-11-2.500L24 44l-6-9.500L7 37l2.500-10L0 24l9.500-3L7 11l11 2.500zM24 15l9 9-9 9-9-9zM0 0l7 11M48 0l-7 11M0 48l7-11M48 48l-7-11"/></pattern>`);
/** A carved stone arch for the right edge of a section. */
const arch = () => h`<svg class="arch" viewBox="0 0 300 760" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><defs>${jaali('jl', 40)}<linearGradient id="stone" x2="1" y2=".3"><stop stop-color="#e9cfa1"/><stop offset=".6" stop-color="#d2ab74"/><stop offset="1" stop-color="#b98c57"/></linearGradient></defs>
<path fill="url(#stone)" d="M300 0v760H190V330c0-26-20-30-20-54 0-22 22-24 24-46s-12-34 4-56 34-16 44-38 6-40 24-54 24-22 34-42z"/><g color="#8d6233"><path fill="url(#jl)" opacity=".75" d="M300 90v670h-74V340c0-30-18-36-18-60s20-26 24-50-8-30 6-48 30-16 40-38 10-38 22-54z"/></g>
<path fill="none" stroke="#f8e8c4" stroke-width="4" d="M190 760V330c0-26-20-30-20-54 0-22 22-24 24-46s-12-34 4-56 34-16 44-38 6-40 24-54 24-22 34-42"/><path fill="none" stroke="#8d6233" stroke-width="2" d="M212 760V336c0-28-18-34-18-58s20-26 24-50-10-30 6-52 30-16 42-40 12-44 34-66"/><path fill="#c79c62" d="M176 700h124v60H176z"/><path fill="#f8e8c4" d="M170 694h130v9H170zM184 640h116v6H184z"/></svg>`;
/** Rings and spokes in gold line, for dark bands. */
const wheel = () => h`<svg class="wheel" viewBox="0 0 400 400" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.200">${[196, 186, 132, 122, 58, 40, 12].map(r => h`<circle cx="200" cy="200" r="${r}"/>`)}${raw(Array.from({ length: 24 }, (_, i) => `<g transform="rotate(${i * 15} 200 200)"><path d="M200 160V78M200 68c-12-14-12-34 0-54 12 20 12 40 0 54zM200 142c-7-7-8-14 0-22 8 8 7 15 0 22zM187 24a13 13 0 0126 0"/></g>`).join(''))}</g></svg>`;

export const opening = (t: T) => h`<section class="opening"><picture><source media="(max-width:700px)" srcset="/static/art/avenue-s.webp"><img src="/static/art/avenue.webp" alt="" width="2000" height="1018" fetchpriority="high"></picture><div class="wrap"><h1>${t('Send your question. We carry it.')}</h1><i class="rule"></i><p>${t('Free help from professionals, for anyone in India.')}</p><p class="row"><a class="btn gold" href="/ask">${t('Ask a question')}</a><a class="btn clear" href="/help">${t('Read a guide')}</a></p></div></section>
<nav class="quick wrap" aria-label="${t('Choose where to go')}">${([['ask', '/ask', 'Ask a question'], ['guide', '/help', 'Get help'], ['chapters', '/chapters', 'Chapters'], ['leaders', '/leaders', 'Leaders'], ['updates', '/updates', 'Updates'], ['join', '/join', 'Join']] as const).map(([i, u, l]) => h`<a href="${u}">${icon(i)}<span>${t(l)}</span></a>`)}</nav>`;

export const who = (t: T) => h`<section class="who"><div class="wrap"><img src="/static/art/banyan.webp" alt="${t('Painting: people talking under a banyan tree')}" width="1100" height="899" loading="lazy"><div>${kick(t('About us'))}<h2>${t('Who we are')}</h2><p>${t('AIPC brings working professionals together, by city and by subject. It has been part of the Indian National Congress since 2017.')}</p><p>${t('Our members answer people’s questions for free. You do not need to be a member, or support any party.')}</p><a class="btn" href="/about">${t('Know more')}</a></div></div>${arch()}</section>`;

/* Everyday places. Each one opens the kind of problem that starts there. The pictures come from scripts/paint.mjs. */
const places: [string, string, string[], string, string][] = [
  ['home', 'Rent and home', ['My landlord will not return my deposit', 'What should I check before I sign?'], '/help?subject=law', '/ask?subject=law'],
  ['shop', 'Starting a business', ['Which licence do I need for a small shop?', 'Can I run a business from home?'], '/help?subject=business', '/ask?subject=business'],
  ['office', 'Job and salary', ['My last salary has not been paid', 'How much notice must I give?'], '/help?subject=work', '/ask?subject=work'],
  ['accounts', 'Tax and GST', ['Do I have to register for GST?', 'Which papers should I keep?'], '/help?subject=tax', '/ask?subject=tax'],
  ['phone', 'Cheated online?', ['Call 1930 straight away. The sooner you call, the better.', 'Then ask us what to do next'], 'tel:1930', '/ask?subject=other'],
  ['school', 'Study and careers', ['Which course suits the job I want?', 'Is this college recognised?'], '/help', '/ask?subject=other'],
  ['clinic', 'Health costs', ['Can someone explain this hospital bill?', 'Which public health scheme can I use?'], '/help', '/ask?subject=other'],
  ['site', 'Building and plans', ['What permission does a new floor need?', 'Is this crack in my wall serious?'], '/help', '/ask?subject=other'],
];
const arrows = (t: T) => h`<div class="arrows" hidden><button type="button" data-go="-1" aria-label="${t('Back')}">←</button><button type="button" data-go="1" aria-label="${t('Next')}">→</button></div>`;
export const topics = (t: T) => h`<section class="topics" aria-labelledby="topics-h"><div class="wrap"><div class="shead"><div>${kick(t('Focus areas'))}<h2 id="topics-h">${t('Where is the problem?')}</h2></div>${arrows(t)}</div>
<ul class="slide" tabindex="0" aria-labelledby="topics-h">${places.map(([id, title, asks, read, ask]) => h`<li class="topic"><img src="/static/art/${id}.webp" alt="" width="720" height="540" loading="lazy"><span class="badge">${icon(id)}</span><h3>${t(title)}</h3>${asks.map(a => h`<p>${t(a)}</p>`)}<div class="ends">${read.startsWith('tel:') ? h`<a class="hot" href="${read}">${t('Call 1930')}</a>` : h`<a href="${read}">${t('Read a guide')}</a>`}<a href="${ask}">${t('Ask about this')}<span class="vh">: ${t(title)}</span></a></div></li>`)}</ul></div></section>`;

/* The journey of a question, in five steps. The flight lines use the coordinates of valley() in scripts/paint.mjs. */
const steps = [['You ask', 'Use your own words. You do not need an account.'], ['Your chapter gets it', 'The head for your city or subject opens it and finds the right person.'], ['An expert answers', 'In plain words, with links to the official source.'], ['Someone checks it', 'A second professional reads every answer before you do.'], ['Back to you, safely', 'Only you and the people helping you can read it. Not solved? Just reply.']];
const legs = ['M2028 705C1800 330 1000 330 420 600', 'M420 600C640 440 960 360 1175 575', 'M1175 575C1240 500 1350 480 1420 560', 'M1420 560C1600 400 1880 480 2028 705'];
const signs: [string, number, number][] = [['Your home', 2028, 1045], ['Your chapter', 330, 905], ['An expert', 985, 920], ['A second check', 1420, 925]];
export const journey = (t: T) => h`<section class="trip" aria-labelledby="trip-h"><div class="wrap thead">${kick(t('How it works'))}<h2 id="trip-h">${t('Watch your question travel')}</h2></div>
<div class="tview" aria-hidden="true"><div class="tworld"><picture><source media="(max-width:860px)" srcset="/static/art/valley-s.webp"><img src="/static/art/valley.webp" alt="" width="2000" height="975" loading="lazy"></picture>
<svg viewBox="29 29 2342 1142">${legs.map(d => h`<path d="${d}"/>`)}</svg>${signs.map(([s, x, y]) => h`<span class="sign" style="left:${((x - 29) / 23.42).toFixed(2)}%;top:${((y - 29) / 11.42).toFixed(2)}%">${t(s)}</span>`)}
<svg class="plane" viewBox="-45 -30 90 60"><path fill="#7A4A12" d="M-13 3L-20 12-7 24z"/><path fill="#fffdf6" d="M42 0L-38-25-13 3z"/><path fill="#E3D3AC" d="M42 0L-38-25-26-9z"/><path fill="#C8923F" d="M42 0L-13 3-7 24z"/></svg></div></div>
<div class="wrap"><ol class="tsteps">${steps.map(([a, b]) => h`<li><h3>${t(a)}</h3><p>${t(b)}</p></li>`)}</ol><p class="row"><a class="btn" href="/ask">${t('Ask a question')}</a><button class="btn line tplay" type="button" data-stop="${t('Pause the movement')}" data-again="${t('Play again')}" hidden></button></p></div></section>`;

export const desk = (t: T) => {
  const chat: [string, string][] = [['u', 'My landlord will not return my deposit. What can I do?'], ['n', 'Sent to the Hyderabad chapter'], ['a', 'Do you have a written agreement, and when did you move out?'], ['u', 'Yes. I moved out two months ago.'], ['n', 'A lawyer is writing your answer'], ['n', 'Checked by a second person'], ['a', 'Your answer is ready. It covers what your agreement says, how to ask in writing, and where to go next.']];
  return h`<section class="desk dark">${wheel()}<div class="wrap"><div>${kick(t('Get help'))}<h2>${t('Talk to someone who knows')}</h2><p class="lead">${t('Tell us what is wrong. A real professional answers, and it is free.')}</p><a class="btn" href="/help">${t('Read a guide')}</a></div>
<div class="chat gl"><div class="ctop">${seal()}<div><b>${t('Your question')}</b><small>${t('Example conversation')}</small></div></div><div class="log" id="demo-chat">${chat.map(([k, s]) => h`<div class="m ${k}">${t(s)}</div>`)}</div><form class="say" method="post" action="/ask/start"><input name="body" aria-label="${t('Type your question')}" placeholder="${t('Type your question')}" maxlength="3000" autocomplete="off"><button class="btn">${t('Ask')}</button></form></div></div></section>` };

/** Frames from the history film that came with the design study. AIPC still has to confirm the dates and the right to use them. */
const frames: [string, string][] = [['1885', 'The first session'], ['1892', 'Early leaders'], ['1902', 'A new century'], ['1908', 'Sessions and leaders'], ['1917', 'The 1910s'], ['1920', 'Non-cooperation'], ['1925', 'The Kanpur session'], ['1934', 'The 1930s'], ['1940', 'The road to freedom'], ['1947', 'Independence'], ['1949', 'A new republic'], ['1959', 'Building industry'], ['1966', 'The 1960s'], ['1978', 'The 1970s'], ['1991', 'The 1990s'], ['2010', 'The 2010s']];
export const exhibition = (t: T) => h`<section class="hist" aria-labelledby="hist-h"><div class="wrap shead"><div>${kick(t('Our story'))}<h2 id="hist-h">${t('History in pictures')}</h2></div><p>${t('Congress began in 1885. AIPC joined the story in 2017.')}</p></div>
<ol class="reel" tabindex="0" aria-labelledby="hist-h">${frames.map(([y, l]) => h`<li><figure><img src="/static/art/h${y}.webp" alt="${t('Collage of historical photographs')}, ${y}" width="660" height="418" loading="lazy"><figcaption><b>${y}</b><span>${t(l)}</span></figcaption></figure></li>`)}</ol>
<div class="wrap hfoot"><nav class="years" aria-label="${t('Choose a year')}" hidden>${frames.map(([y]) => h`<button type="button">${y}</button>`)}</nav>${arrows(t)}</div><div class="wrap hend"><a class="btn line" href="/story">${t('Open the album')}</a><small>${t('Pictures from the reference film. AIPC must confirm the dates and rights before launch.')}</small></div></section>`;

export const chairman = (t: T, ch: Row) => h`<section class="chair"><div class="wrap">${chairPhoto(ch, 'big-ph')}<div>${kick(t('From our chairman'))}<h2>${ch.title}</h2><p class="role">${ch.lead}</p><blockquote>${short(ch.body)}</blockquote><a class="btn" href="/leaders">${t('Meet the leaders')}</a></div></div></section>`;

const experts: [string, string, string][] = [
  ['Lawyers', 'Rent, contracts, consumer rights and family matters.', 'law'], ['Accountants', 'Tax, GST and keeping your business papers in order.', 'tax'], ['Founders', 'Starting up, first licences and finding your feet.', 'business'],
  ['Engineers', 'Building safety, technical work and training.', 'other'], ['Teachers', 'Courses, exams and choosing what to study next.', 'other'], ['IT professionals', 'Online safety, digital tools and technology jobs.', 'other'],
  ['Architects', 'Plans, permissions and hiring the right builder.', 'other'], ['Artists', 'Contracts, copyright and getting paid fairly.', 'other'], ['Designers', 'Branding, products and working with clients.', 'other'],
];
/** The orbit from design 6. Without scripts it is a plain list of links. */
export const people = (t: T) => h`<section class="orbit dark" aria-labelledby="orbit-h"><div class="wrap"><div>${kick(t('Choose a profession'))}<h2 id="orbit-h">${t('Every kind of expert, around you')}</h2>
<div class="ocard" aria-live="polite"><h3>${t(experts[0][0])}</h3><p>${t(experts[0][1])}</p><a class="btn" href="/ask?subject=${experts[0][2]}">${t('Ask about this')}</a></div>
<button class="ostop" type="button" aria-pressed="false">${t('Pause the movement')}</button>
<ul class="olist">${experts.map(([n, d, s]) => h`<li><a href="/ask?subject=${s}"><b>${t(n)}</b><span>${t(d)}</span></a></li>`)}</ul></div>
<div class="stage" role="group" aria-label="${t('Choose a profession')}"><canvas aria-hidden="true"></canvas>${seal('osun')}</div></div></section>`;

export const latest = (t: T, news: Row[]): Raw | string => news.length ? h`<section class="fresh dark">${wheel()}<div class="wrap"><div class="shead"><div>${kick(t('What is new'))}<h2>${t('Latest updates')}</h2></div><a class="btn clear" href="/updates">${t('View more')}</a></div><div class="grid three">${news.map((n, i) => h`<a class="fcard" href="/updates"><img src="/static/art/${['school', 'office', 'clinic'][i % 3]}.webp" alt="" width="720" height="540" loading="lazy"><small>${n.kind === 'event' ? when(n.starts_at) : day(n.created_at)}</small><h3>${n.title}</h3>${n.place ? h`<p>${n.place}</p>` : ''}</a>`)}</div></div></section>` : '';

export const joining = (t: T) => h`<section class="joinb"><div class="wrap"><div>${kick(t('Join'))}<h2>${t('Help carry the answers')}</h2><p>${t('Become a verified member for {fee} for two years. We check your profession first. You pay only after approval.')}</p><a class="btn" href="/join">${t('See who can apply')}</a></div>${seal('s')}</div></section>`;

export const teamCount = (rows: Record<string, any>[]) => rows.reduce<Record<string, number>>((a, r) => (r.state && r.open && (a[r.state] = (a[r.state] ?? 0) + 1), a), {});
