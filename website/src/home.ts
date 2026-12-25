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

/** Portraits that appear as you move over the picture on the Leaders page: picture name and person. AIPC must confirm the rights to them. */
const faces = [['gandhi', 'Mahatma Gandhi'], ['nehru', 'Jawaharlal Nehru'], ['patel', 'Vallabhbhai Patel'], ['indira', 'Indira Gandhi'], ['rajiv', 'Rajiv Gandhi'], ['rao', 'P. V. Narasimha Rao'], ['manmohan', 'Dr. Manmohan Singh'], ['sonia', 'Sonia Gandhi'], ['rahul', 'Rahul Gandhi'], ['kharge', 'Mallikarjun Kharge']];
export const leadersTop = (t: T) => h`<section class="opening"><picture><source media="(max-width:700px)" srcset="/static/art/avenue-s.webp"><img src="/static/art/avenue.webp" alt="" width="2000" height="1018" fetchpriority="high"></picture><div class="faces">${faces.map(([f, n]) => h`<figure><img src="/static/art/relief-${f}.webp" alt="" width="420" height="456" loading="lazy"><figcaption>${t(n)}</figcaption></figure>`)}</div><div class="wrap"><h1>${t('Leaders, then and now')}</h1><i class="rule"></i><p>${t('The leaders who shaped the Congress, and the people who lead our teams today.')}</p><p class="row"><a class="btn gold" href="#teams">${t('See today’s teams')}</a></p></div><button class="faces-btn" type="button" aria-pressed="false" hidden>${t('Show all leaders')}</button></section>`;
export const quick = (t: T) => h`<nav class="quick wrap" aria-label="${t('Choose where to go')}">${([['ask', '/ask', 'Ask a question'], ['leaders', '/leaders', 'Leaders'], ['chapters', '/chapters', 'Chapters'], ['updates', '/updates', 'Updates'], ['guide', '/help', 'Get help'], ['join', '/join', 'Become a member']] as const).map(([i, u, l]) => h`<a href="${u}">${icon(i)}<span>${t(l)}</span></a>`)}</nav>`;

/** Group meetings in About us: Congress through the years, then AIPC last. To add more AIPC photos, put them in public/walk and add them at the end. AIPC must confirm the words and the rights. */
type Meeting = [file: string, width: number, height: number, year: string, text: string, alt: string];
export const meetings: Meeting[] = [
  ['walk/session', 1166, 672, '1885', 'The first Congress session, Bombay', 'Photo: the people at the first session, in rows'],
  ['walk/simon', 720, 519, '1927', 'Congress decides to boycott the Simon Commission', 'Photo: five Congress leaders, three of them seated'],
  ['walk/lahore', 720, 450, '1929', 'Congress asks for full freedom', 'Photo: a large crowd around a speaker, under rows of flags'],
  ['walk/drafting', 720, 409, '1947', 'The Constituent Assembly at work', 'Photo: members on the benches of the Constituent Assembly'],
  ['walk/plenary', 720, 335, '2010', 'The Congress plenary in Burari', 'Photo: leaders seated on a stage, with past leaders painted behind them'],
  ['walk/cwc18', 720, 285, '2018', 'The Congress Working Committee meets', 'Photo: members seated on both sides of a long hall'],
  ['walk/cwc19', 720, 450, '2019', 'The Congress Working Committee in Ahmedabad', 'Photo: the committee in rows outside a building'],
  ['walk/aipc', 1600, 1000, 'Today', 'All India Professionals’ Congress: a discussion on professionals and politics', 'Photo: a speaker with a microphone and six people seated on a stage, in front of an AIPC banner'],
];
/** public/pictures.js plays these one after another and stops on AIPC. Without scripts this is a row to swipe. */
const flow = (t: T) => h`<section class="flow" aria-label="${t('Group meetings, from 1885 to today')}"><div class="fl" tabindex="0">${meetings.map(([f, w, x, y, a, alt], i) => h`<figure${i === meetings.length - 1 ? h` class="last"` : w / x > 1.9 ? h` class="wide"` : ''}><img src="/static/${f}.webp" alt="${t(alt)}" width="${w}" height="${x}"${i > 1 ? h` loading="lazy"` : ''} decoding="async"><figcaption><b>${t(y)}</b><span>${t(a)}</span></figcaption></figure>`)}</div>
<div class="flc" hidden><span class="fls" aria-hidden="true">${meetings.map(() => h`<i></i>`)}</span><button type="button" class="flp" aria-label="${t('Pause')}" data-play="${t('Play')}" data-pause="${t('Pause')}"><svg viewBox="0 0 24 24" width="20" aria-hidden="true"><path class="p1" d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/><path class="p2" d="M8 5l11 7-11 7z"/></svg></button><button type="button" data-go="-1" aria-label="${t('Back')}">←</button><button type="button" data-go="1" aria-label="${t('Next')}">→</button></div></section>`;
export const who = (t: T) => h`<section class="who"><div class="wrap">${flow(t)}<div>${kick(t('About us'))}<h2>${t('Who we are')}</h2><p>${t('AIPC brings working professionals together, by city and by subject. It has been part of the Indian National Congress since 2017.')}</p><p>${t('Our members answer people’s questions. You do not need to be a member, or support any party.')}</p><a class="btn" href="/about">${t('Know more')}</a></div></div>${arch()}</section>`;

/** How a question travels, on one line with arrows. */
export const path = (t: T) => h`<section class="path" aria-labelledby="path-h"><div class="wrap"><h2 id="path-h">${t('How your question is answered')}</h2><ol>${([['ask', 'You ask', 'Tell us what is wrong, in your own words.'], ['leaders', 'An expert answers', 'A professional in that field writes the answer.'], ['join', 'A second person checks', 'Another professional reads it before you do.'], ['guide', 'You get your answer', 'It comes back to you, with the next steps.']] as const).map(([i, a, b]) => h`<li>${icon(i)}<h3>${t(a)}</h3><p>${t(b)}</p></li>`)}</ol></div></section>`;

/* Everyday places. Each one opens the kind of problem that starts there. */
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
<ul class="slide" tabindex="0" aria-labelledby="topics-h">${places.map(([id, title, asks, read, ask]) => h`<li class="topic"><span class="tile">${icon(id)}</span><h3>${t(title)}</h3>${asks.map(a => h`<p>${t(a)}</p>`)}<div class="ends">${read.startsWith('tel:') ? h`<a class="hot" href="${read}">${t('Call 1930')}</a>` : h`<a href="${read}">${t('Read a guide')}</a>`}<a href="${ask}">${t('Ask about this')}<span class="vh">: ${t(title)}</span></a></div></li>`)}</ul></div></section>`;

export const desk = (t: T) => {
  const chat: [string, string][] = [['u', 'My landlord will not return my deposit. What can I do?'], ['n', 'Sent to a lawyer'], ['a', 'Do you have a written agreement, and when did you move out?'], ['u', 'Yes. I moved out two months ago.'], ['n', 'A lawyer is writing your answer'], ['n', 'Checked by a second person'], ['a', 'Your answer is ready. It covers what your agreement says, how to ask in writing, and where to go next.']];
  return h`<section class="desk dark">${wheel()}<div class="wrap"><div>${kick(t('Get help'))}<h2>${t('Talk to someone who knows')}</h2><p class="lead">${t('Tell us what is wrong. A real professional answers.')}</p><a class="btn" href="/help">${t('Read a guide')}</a></div>
<div class="chat gl"><div class="ctop">${seal()}<div><b>${t('Your question')}</b><small>${t('Example conversation')}</small></div></div><div class="log" id="demo-chat">${chat.map(([k, s]) => h`<div class="m ${k}">${t(s)}</div>`)}</div><form class="say" method="post" action="/ask/start"><input name="body" aria-label="${t('Type your question')}" placeholder="${t('Type your question')}" maxlength="3000" autocomplete="off"><button class="btn">${t('Ask')}</button></form></div></div></section>` };

export const chairman = (t: T, ch: Row) => h`<section class="chair"><div class="wrap">${chairPhoto(ch, 'big-ph')}<div>${kick(t('From our chairman'))}<h2>${ch.title}</h2><p class="role">${ch.lead}</p><blockquote>${short(ch.body)}</blockquote><a class="btn" href="/leaders">${t('Meet the leaders')}</a></div></div></section>`;

/** Four on the small ring, six on the middle one, eight on the large one. public/orbit.js counts on this order. */
const experts: [string, string, string][] = [
  ['Lawyers', 'Rent, contracts, consumer rights and family matters.', 'law'], ['Doctors', 'Understanding reports, and finding the right care.', 'other'], ['Teachers', 'Courses, exams and choosing what to study next.', 'other'], ['Founders', 'Starting up, first licences and finding your feet.', 'business'],
  ['Engineers', 'Building safety, technical work and training.', 'other'], ['Accountants', 'Tax, GST and keeping your business papers in order.', 'tax'], ['Nurses', 'Care at home, and nursing as a career.', 'other'], ['Architects', 'Plans, permissions and hiring the right builder.', 'other'], ['Bankers', 'Loans, savings and reading the small print.', 'other'], ['Scientists', 'Research, study abroad and careers in science.', 'other'],
  ['IT professionals', 'Online safety, digital tools and technology jobs.', 'other'], ['Artists', 'Contracts, copyright and getting paid fairly.', 'other'], ['Journalists', 'Checking facts, and telling your story clearly.', 'other'], ['Designers', 'Branding, products and working with clients.', 'other'], ['Economists', 'Prices, budgets and what they mean for your home.', 'other'], ['Writers', 'Books, publishing and clear letters.', 'other'], ['Pharmacists', 'Taking medicines safely, and lower-cost options.', 'other'], ['Social workers', 'Finding support for families and older people.', 'other'],
];
/** The orbit from design 6. Without scripts it is a plain list of links. */
export const people = (t: T) => h`<section class="orbit dark" aria-labelledby="orbit-h"><div class="wrap"><div>${kick(t('Choose a profession'))}<h2 id="orbit-h">${t('Every kind of expert, around you')}</h2>
<div class="ocard" aria-live="polite"><h3>${t(experts[0][0])}</h3><p>${t(experts[0][1])}</p><a class="btn" href="/ask?subject=${experts[0][2]}">${t('Ask about this')}</a></div>
<button class="ostop" type="button" aria-pressed="false">${t('Pause the movement')}</button>
<ul class="olist">${experts.map(([n, d, s]) => h`<li><a href="/ask?subject=${s}"><b>${t(n)}</b><span>${t(d)}</span></a></li>`)}</ul></div>
<div class="stage" role="group" aria-label="${t('Choose a profession')}"><canvas aria-hidden="true"></canvas>${seal('osun')}</div></div></section>`;

/** The picture that fits the words of an update. */
const pictures: [RegExp, string][] = [[/\b(rent|rental|landlord|home|house|flat)/i, 'home'], [/\b(business|shop|founder|start)/i, 'shop'], [/\b(tax|gst|account)/i, 'accounts'], [/\b(fraud|cyber|online|phone|scam)/i, 'phone'], [/\b(health|hospital|doctor|clinic)/i, 'clinic'], [/\b(building|engineer|architect)/i, 'site'], [/\b(school|study|course|exam|teach|career)/i, 'school']];
export const pictureFor = (title: string) => pictures.find(([r]) => r.test(title))?.[1] ?? 'office';
export const latest = (t: T, news: Row[]): Raw | string => news.length ? h`<section class="fresh dark">${wheel()}<div class="wrap"><div class="shead"><div>${kick(t('What is new'))}<h2>${t('Latest updates')}</h2></div><a class="btn clear" href="/updates">${t('View more')}</a></div><div class="grid three">${news.map(n => h`<a class="fcard" href="/updates"><img src="/static/art/${pictureFor(n.title)}.webp" alt="" width="720" height="540" loading="lazy"><small>${n.kind === 'event' ? when(n.starts_at) : day(n.created_at)}</small><h3>${n.title}</h3>${n.place ? h`<p>${n.place}</p>` : ''}</a>`)}</div></div></section>` : '';

export const joining = (t: T) => h`<section class="joinb"><div class="wrap"><div>${kick(t('Become a member'))}<h2>${t('Help carry the answers')}</h2><p>${t('Answer questions in your own field, join the discussions and meet professionals across India. We check your profession first.')}</p><a class="btn" href="/join">${t('See who can apply')}</a></div>${seal('s')}</div></section>`;

export const teamCount = (rows: Record<string, any>[]) => rows.reduce<Record<string, number>>((a, r) => (r.state && r.open && (a[r.state] = (a[r.state] ?? 0) + 1), a), {});
