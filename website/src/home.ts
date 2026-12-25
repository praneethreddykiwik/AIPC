import { h, raw, prose, type Raw } from './html.ts';
import type { Row } from './db.ts';
import type { T } from './i18n.ts';
import { seal, asset } from './web.ts';
import { short, eventPhoto } from './sections.ts';

/* Line icons, drawn on a 32 grid. */
const paths: Record<string, string> = {
  ask: 'M5 7h22v15H15l-6 5v-5H5zM11 13h10M11 17h6', guide: 'M16 8c-3-2-7-2-11-1v18c4-1 8-1 11 1 3-2 7-2 11-1V7c-4-1-8-1-11 1zM16 8v18', chapters: 'M16 28s9-8.500 9-15a9 9 0 10-18 0c0 6.500 9 15 9 15zM16 16.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7z',
  leaders: 'M11.500 14a4 4 0 100-8 4 4 0 000 8zM4 26c0-5 3-8 7.500-8s7.500 3 7.500 8M21 14a3.500 3.500 0 100-7M22 18c3.500 0 6 2.700 6 7', updates: 'M6 8h20v18H6zM6 13h20M11 5v5M21 5v5M11 18h4M11 22h9', join: 'M16 4l9 4v7c0 6-4 10.500-9 13-5-2.500-9-7-9-13V8zM12 16l3 3 6-6',
  teach: 'M3 13l13-6 13 6-13 6zM9 16v7c4 3 10 3 14 0v-7M29 13v8', health: 'M16 27S5 20 5 12.500A5.800 5.800 0 0116 10a5.800 5.800 0 0111 2.500C27 20 16 27 16 27zM9 16h4l2-4 3 7 2-3h3', law: 'M16 5v21M10 26h12M7 9h18M7 9l-4 9a4.500 4.500 0 008 0zM25 9l-4 9a4.500 4.500 0 008 0z', finance: 'M8 5h16v22l-3-2-2.500 2-2.500-2-2.500 2-2.500-2-3 2zM12 10h8M12 14h8M13 10c5 0 5 8 0 8l5 4',
  it: 'M5 7h22v14H5zM12 26h8M16 21v5M13 11l-3 3 3 3M19 11l3 3-3 3', engineer: 'M14.2 8.0L14.2 4.9L17.8 4.9L17.8 8.0L20.3 9.0L22.6 6.9L25.1 9.4L23.0 11.7L24.0 14.2L27.1 14.2L27.1 17.8L24.0 17.8L23.0 20.3L25.1 22.6L22.6 25.1L20.3 23.0L17.8 24.0L17.8 27.1L14.2 27.1L14.2 24.0L11.7 23.0L9.4 25.1L6.9 22.6L9.0 20.3L8.0 17.8L4.9 17.8L4.9 14.2L8.0 14.2L9.0 11.7L6.9 9.4L9.4 6.9L11.7 9.0zM16 12a4 4 0 100 8 4 4 0 000-8z', build: 'M6 27V9l12-4v22M18 12h8v15M4 27h24M10 13h4M10 18h4M10 23h4', farm: 'M16 28V13M16 18c-6 0-9-3-9-9 6 0 9 3 9 9zM16 15c0-6 3-9 9-9 0 6-3 9-9 9zM8 28h16',
  energy: 'M18 4L8 18h7l-1 10 10-14h-7z', policy: 'M4 12L16 5l12 7zM7 12v11M13 12v11M19 12v11M25 12v11M4 27h24M5 23h22', business: 'M4 11h24v14H4zM12 11V7h8v4M4 17h24M14.500 17v3h3v-3', shop: 'M6 13v13h20V13M4 13l3-7h18l3 7a4 4 0 01-8 0 4 4 0 01-8 0 4 4 0 01-8 0zM13 26v-6h6v6',
  media: 'M12 15V9a4 4 0 018 0v6a4 4 0 01-8 0zM8 14v1a8 8 0 0016 0v-1M16 23v5M11 28h10', art: 'M16 5a11 11 0 100 22c3 0 2-3 1-4-1-2 0-4 3-4h3c3 0 4-2 4-4 0-6-5-10-11-10zM10.500 14v.1M14 9.500v.1M20 10v.1M10.500 19v.1', move: 'M3 8h15v14H3zM18 13h6l5 5v4H18zM9 25a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM23 25a2.500 2.500 0 100-5 2.500 2.500 0 000 5z', hotel: 'M4 7v19M4 21h24v5M28 21v-3a4 4 0 00-4-4H13v7M8.500 18a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  trade: 'M20 5a7 7 0 00-6 9L5 23l4 4 9-9a7 7 0 009-8l-4 4-5-1-1-5 4-4z', safety: 'M16 4l10 4v8c0 6-4 10-10 12C10 26 6 22 6 16V8zM16 11l1.700 3.500 3.800.5-2.800 2.700.7 3.800-3.400-1.800-3.400 1.800.7-3.800-2.800-2.700 3.800-.5z',
};
export const icon = (n: string) => h`<svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="${paths[n]}"/></svg>`;
const kick = (s: string) => h`<p class="kick">${s}</p>`;

/** Rings and spokes in gold line, for dark bands. */
const wheel = () => h`<svg class="wheel" viewBox="0 0 400 400" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.200">${[196, 186, 132, 122, 58, 40, 12].map(r => h`<circle cx="200" cy="200" r="${r}"/>`)}${raw(Array.from({ length: 24 }, (_, i) => `<g transform="rotate(${i * 15} 200 200)"><path d="M200 160V78M200 68c-12-14-12-34 0-54 12 20 12 40 0 54zM200 142c-7-7-8-14 0-22 8 8 7 15 0 22zM187 24a13 13 0 0126 0"/></g>`).join(''))}</g></svg>`;

export const quick = (t: T) => h`<nav class="quick wrap" aria-label="${t('Choose where to go')}">${([['ask', '/ask', 'Ask a question'], ['leaders', '/leaders', 'Leaders'], ['chapters', '/chapters', 'Chapters'], ['updates', '/updates', 'Updates'], ['guide', '/help', 'Read a guide'], ['join', '/join', 'Become a member']] as const).map(([i, u, l]) => h`<a href="${u}">${icon(i)}<span>${t(l)}</span></a>`)}</nav>`;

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
export const who = (t: T) => h`<section class="who"><div class="wrap">${flow(t)}<div>${kick(t('About us'))}<h2>${t('Who we are')}</h2><p>${t('All India Professionals’ Congress brings together professionals from every field to serve the public. It has been part of the Indian National Congress since 2017.')}</p><p>${t('Our experts offer guidance on work, business and the law. You need not be a member, or support any party, to seek it.')}</p><a class="btn" href="/about">${t('Know more')}</a></div></div></section>`;

/** How a question travels, on one line with arrows. */
export const path = (t: T) => h`<section class="path" aria-labelledby="path-h"><div class="wrap"><h2 id="path-h">${t('How we guide you')}</h2><ol>${([['ask', 'You ask', 'Share your concern in your own words.'], ['leaders', 'An expert answers', 'A professional in the relevant field prepares your answer.'], ['join', 'Review', 'A second professional reviews it with care.'], ['guide', 'You receive guidance', 'It reaches you privately, with clear next steps.']] as const).map(([i, a, b]) => h`<li>${icon(i)}<h3>${t(a)}</h3><p>${t(b)}</p></li>`)}</ol></div></section>`;

/** The 18 industries from the AIPC master document. The subject decides which team gets the question. Each box turns to a photo in public/fields: 17 from Unsplash (free licence) and the Parliament photo from Wikimedia Commons. */
export const industries: [icon: string, name: string, subject: string][] = [
  ['teach', 'Education and research', 'other'], ['health', 'Healthcare', 'other'], ['law', 'Law and justice', 'law'], ['finance', 'Finance and accounting', 'tax'], ['it', 'Information technology', 'other'], ['engineer', 'Engineering and manufacturing', 'other'],
  ['build', 'Architecture and real estate', 'other'], ['farm', 'Agriculture', 'other'], ['energy', 'Energy and environment', 'other'], ['policy', 'Public policy and civil society', 'other'], ['business', 'Business and start-ups', 'business'], ['shop', 'Retail and e-commerce', 'business'],
  ['media', 'Media and entertainment', 'other'], ['art', 'Art, design and culture', 'other'], ['move', 'Transport and logistics', 'other'], ['hotel', 'Hospitality, tourism and sports', 'other'], ['trade', 'Skilled trades and services', 'work'], ['safety', 'Defence and emergency services', 'other'],
];
export const topics = (t: T) => h`<section class="topics" aria-labelledby="topics-h"><div class="wrap"><div class="shead"><div>${kick(t('Focus areas'))}<h2 id="topics-h">${t('How can we help you?')}</h2></div><p>${t('Guidance across 18 industries. Choose the one closest to your concern.')}</p></div>
<ul class="inds">${industries.map(([i, n, s]) => h`<li><a href="/ask?subject=${s}"><span class="box"><span class="f1">${icon(i)}<span>${t(n)}</span></span><span class="f2" aria-hidden="true"><img src="/static/fields/${i}.webp" alt="" width="640" height="540" loading="lazy" decoding="async"><b>${t(n)}</b></span></span></a></li>`)}</ul></div></section>`;

/** Highlighted events: what is coming, what is on today, and what has ended. */
export const eventsBand = (t: T, rows: Row[], te: boolean) => {
  const ist = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(te ? 'te-IN' : 'en-GB', { ...o, timeZone: 'Asia/Kolkata' }), dayOf = (d: unknown) => new Date(d as string).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), now = dayOf(new Date());
  const at = (r: Row) => new Date(r.starts_at).getTime(), next = rows.filter(r => dayOf(r.starts_at) > now).sort((a, b) => at(a) - at(b)), today = rows.filter(r => dayOf(r.starts_at) === now).sort((a, b) => at(a) - at(b)), past = rows.filter(r => dayOf(r.starts_at) < now).sort((a, b) => at(b) - at(a));
  const card = (e: Row, cls: string) => { const d = new Date(e.starts_at), pic = eventPhoto(e); return h`<li><a class="evk" href="/events/${e.id}">${pic ? h`<img src="${pic}" alt="" loading="lazy" decoding="async">` : ''}${cls === 'past' ? '' : h`<em class="evtag">${t(cls === 'now' ? 'Today' : 'Upcoming')}</em>`}<span class="evt"><time datetime="${d.toISOString()}"><b>${ist(d, { day: 'numeric' })}</b>${ist(d, { month: 'short' })}</time><span><b>${e.title}</b>${e.place ? h`<small>${e.place}</small>` : ''}</span></span></a></li>` };
  const col = (cls: string, name: string, l: Row[], none: string) => h`<div class="evc ${cls}${l.length ? '' : ' none'}"><h3>${t(name)}</h3>${l.length ? h`<ul>${l.slice(0, 3).map(e => card(e, cls))}</ul>` : h`<p>${t(none)}</p>`}</div>`;
  return h`<section class="evb dark" aria-labelledby="evb-h">${wheel()}<div class="wrap"><div class="shead"><div>${kick(t('Events'))}<h2 id="evb-h">${t('Meet us at an event')}</h2></div><a class="btn clear" href="/updates">${t('All updates and events')}</a></div><div class="evg">${col('now', 'Happening today', today, 'No event today.')}${col('next', 'Upcoming', next, 'New events will appear here soon.')}${col('past', 'Concluded', past, 'Past events will appear here.')}</div></div></section>`;
};

/** The chairman's message, straight after the timeline, which ends with his photo and name. The office can change the words under Site pages. */
export const chairman = (t: T, ch: Row) => { const intro = short(ch.body), long = ch.body.trim() !== intro; return h`<section class="chair" id="chairman" aria-labelledby="chair-h"><div class="wrap"><div>${kick(t('From our chairman'))}<h2 id="chair-h">${t('A message to every professional')}</h2><p class="role">${ch.title}</p></div><div class="ctext">${long ? h`<details><summary><span class="q">${intro}</span><span class="btn gold rm">${t('Read more')}</span></summary><div class="full">${prose(ch.body, true)}</div></details>` : h`<blockquote>${intro}</blockquote><a class="btn gold" href="/leaders">${t('Read more')}</a>`}</div></div></section>` };

/** Three circles, from the inside out. Everyone here belonged to the Congress party, and worked in the profession on their circle.
 *  r: circle, f: half a face, band: the half circle that carries the name. */
const circles: { title: string; r: number; f: number; band: number; faces: [string, string][] }[] = [
  { title: 'Economists', r: 176, f: 45, band: 110, faces: [['manmohan', 'Dr. Manmohan Singh'], ['naoroji', 'Dadabhai Naoroji'], ['gokhale', 'Gopal Krishna Gokhale']] },
  { title: 'Authors and journalists', r: 310, f: 47, band: 242, faces: [['azad', 'Maulana Abul Kalam Azad'], ['naidu', 'Sarojini Naidu'], ['tharoor', 'Shashi Tharoor'], ['rao', 'P. V. Narasimha Rao']] },
  { title: 'Lawyers', r: 446, f: 49, band: 378, faces: [['gandhi', 'Mahatma Gandhi'], ['nehru', 'Jawaharlal Nehru'], ['patel', 'Sardar Vallabhbhai Patel'], ['bonnerjee', 'W. C. Bonnerjee'], ['kharge', 'Mallikarjun Kharge']] },
];
/** The names of the professions turn around their circles; the people stay in place. public/orbit.js only adds the pause button. Without scripts, or with less movement, everything stands still. */
export const people = (t: T) => h`<section class="orbit dark" aria-labelledby="orbit-h"><div class="wrap"><div class="otext">${kick(t('Professionals in the Congress'))}<h2 id="orbit-h">${t('A tradition of professional leadership')}</h2><p>${t('Economists, authors, journalists and lawyers have shaped the Congress from its earliest days. Today, professionals from every field carry that work forward.')}</p><dl class="onames">${circles.map(c => h`<div><dt>${t(c.title)}</dt><dd>${c.faces.map(f => t(f[1])).join(', ')}</dd></div>`)}</dl><button class="ostop" type="button" aria-pressed="false" hidden>${t('Pause the movement')}</button></div>
<div class="rings3" aria-hidden="true"><svg class="rt" viewBox="0 0 1000 1000">${circles.map(({ r, band }) => h`<circle cx="500" cy="500" r="${r}"/><circle class="otrack" cx="500" cy="500" r="${band}"/>`)}</svg>${circles.map(({ title, band }, i) => h`<svg class="rt turn s${i}" viewBox="0 0 1000 1000"><path class="oband" d="M${500 - band} 500a${band} ${band} 0 01${band * 2} 0"/><path id="rt${i}" d="M${508 - band} 500a${band - 8} ${band - 8} 0 01${band * 2 - 16} 0"/><text><textPath href="#rt${i}" startOffset="50%" text-anchor="middle">${t(title)}</textPath></text></svg>`)}${circles.map(({ r, f, faces }, i) => h`<ul class="spin" style="--f:${f / 10}cqw;--r:${r / 10}cqw">${faces.map(([k, n], j) => h`<li style="--a:${Math.round(j * 360 / faces.length + [0, 45, 0][i])}deg"><img src="${asset(`art/face-${k}.webp`)}" alt="" title="${t(n)}" width="400" height="400" loading="lazy"></li>`)}</ul>`)}${seal('osun')}</div></div></section>`;

export const joining = (t: T) => h`<section class="joinb"><div class="wrap"><div>${kick(t('Become a member'))}<h2>${t('Put your expertise to public service')}</h2><p>${t('Offer guidance in your field, contribute to informed discussion and connect with professionals across India. Every member’s profession is verified.')}</p><p class="row"><a class="btn" href="/join">${t('Become a member')}</a><a class="btn line" href="/ask">${t('Ask a question')}</a><a class="btn line" href="/donate">${t('Donate')}</a></p></div>${seal('s')}</div></section>`;

export const teamCount = (rows: Record<string, any>[]) => rows.reduce<Record<string, number>>((a, r) => (r.state && r.open && (a[r.state] = (a[r.state] ?? 0) + 1), a), {});
