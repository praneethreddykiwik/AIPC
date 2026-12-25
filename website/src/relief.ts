/* The top of About us: a wall of leaders cut in stone, and under it an exhibition that turns as the page scrolls.
   Both work like the design page AIPC sent (High Fidelity Homepage v1.2). public/relief.js moves them.
   Without scripts, or with less movement, the wall shows softly behind the words and the exhibition is a row to swipe. */
import { h } from './html.ts';
import type { Row } from './db.ts';
import type { T } from './i18n.ts';
import { asset } from './web.ts';
import { meetings } from './home.ts';
import { parts } from './walk.ts';

/** The place of each portrait: its middle from the left and the top, and its width, in percent. */
const wall: [file: string, name: string, x: number, y: number, w: number][] = [
  ['gandhi', 'Mahatma Gandhi', 14, 38, 20], ['nehru', 'Jawaharlal Nehru', 34, 24, 18], ['patel', 'Vallabhbhai Patel', 49, 42, 18], ['sonia', 'Sonia Gandhi', 68, 24, 18], ['indira', 'Indira Gandhi', 87, 38, 20],
  ['rajiv', 'Rajiv Gandhi', 14, 78, 18], ['rahul', 'Rahul Gandhi', 32, 76, 18], ['rao', 'P. V. Narasimha Rao', 52, 80, 18], ['manmohan', 'Dr. Manmohan Singh', 70, 72, 18], ['kharge', 'Mallikarjun Kharge', 88, 80, 18],
];
export const reliefTop = (t: T, p: Row) => h`<section class="relief" aria-label="${p.title}"><div class="rstage" aria-hidden="true"><div class="rfield">${wall.map(([f, n, x, y, w]) => h`<div class="rfig" style="--px:${x}%;--py:${y}%;--pw:${w}%"><img src="${asset(`relief/${f}.webp`)}" alt="" width="520" height="700" decoding="async"><span>${t(n)}</span></div>`)}</div><div class="rgrain"></div></div>
<div class="rcopy"><h1>${p.title}</h1><p>${p.lead}</p><a class="btn gold" href="/story">${t('Our story')}</a></div>
<div class="rtools"><button type="button" aria-pressed="false" data-on="${t('Hide the leaders')}" data-off="${t('Show all leaders')}" hidden><span>${t('Show all leaders')}</span> <i aria-hidden="true">↗</i></button><a href="#history">${t('Our history in pictures')} ↓</a></div></section>`;

/** Photos already used and named in the story and in the group meetings, so every year and name has one source. */
const person = (name: string, photo: string, title = name) => { const p = parts.find(x => x.name === name)!, [f, w, x] = p.photos.find(q => q[0] === photo)!; return { src: `walk/${f}.webp`, w, x, year: p.year, title, job: p.job, face: true } };
const group = (file: string) => { const [f, w, x, year, title] = meetings.find(m => m[0] === 'walk/' + file)!; return { src: f + '.webp', w, x, year, title, job: 'Congress history', face: false } };
const now = (file: string, title: string) => ({ src: `gallery/${file}.webp`, w: 1280, x: 853, year: '2026', title, job: 'All India Professionals’ Congress', face: false });
const cards = () => [group('session'), { src: 'walk/bonnerjee.webp', w: 504, x: 800, year: '1885', title: 'W. C. Bonnerjee, barrister', job: 'Congress history', face: true }, person('Mahatma Gandhi', 'gandhi'), person('Maulana Azad', 'azad', 'Maulana Abul Kalam Azad'), group('simon'), group('lahore'), person('Jawaharlal Nehru', 'nehru'), group('drafting'), person('Sardar Patel', 'patel', 'Sardar Vallabhbhai Patel'), person('Dr. B. R. Ambedkar', 'ambedkar'), person('Indira Gandhi', 'indira'), person('Rajiv Gandhi', 'rajiv'), person('P. V. Narasimha Rao', 'rao'), person('Sonia Gandhi', 'sonia'), person('Dr. Manmohan Singh', 'manmohan'), group('plenary'), { ...person('All India Professionals’ Congress begins', 'tharoor', 'Shashi Tharoor, founder chairman'), job: 'All India Professionals’ Congress' }, group('cwc18'), group('cwc19'), person('Rahul Gandhi', 'rahul'), now('think-stage', 'Think 2029: professional symposium'), now('tamil-nadu-hall', 'Tamil Nadu Annual Summit 2026')];
export const exhibition = (t: T) => { const l = cards(), n = l.length; return h`<section class="hist" id="history" aria-labelledby="hist-h"><div class="hstick"><div class="hhead"><h2 id="hist-h">${t('Our history in pictures')}</h2><p>${t('Leaders, sessions and our own events, from 1885 to today.')}</p></div>
<div class="hscene"><b class="hmark" aria-hidden="true">1885<br><span>${t('Today')}</span></b><div class="hcards">${l.map((c, i) => h`<button type="button" class="hcard${c.face ? ' prt' : ''}" data-year="${t(c.year)}" data-title="${t(c.title)}" data-job="${t(c.job)}"><img src="${asset(c.src)}" alt="" width="${c.w}" height="${c.x}"${i > 3 ? h` loading="lazy"` : ''} decoding="async"><span>${t(c.year)} · ${t(c.title)}</span></button>`)}</div></div>
<div class="hcap" hidden><div class="hnow" aria-live="polite"><span class="hjob"></span><p><strong></strong><span class="htitle"></span></p></div><select aria-label="${t('Go to a photo')}">${l.map((c, i) => h`<option value="${i}">${t(c.year)} · ${t(c.title)}</option>`)}</select><div class="hbtns"><button type="button" data-go="-1" aria-label="${t('Back')}">←</button><span class="hcount">01 / ${n}</span><button type="button" data-go="1" aria-label="${t('Next')}">→</button></div></div>
<div class="hbar" hidden><i></i></div><div class="hfoot"><span class="hhint" data-scroll="${t('Scroll to explore. Click a photo to see it larger.')}" data-swipe="${t('Swipe or use the arrows. Tap a photo to see it larger.')}"></span><a href="#after-history">${t('Skip the pictures')} ↓</a></div></div>
<dialog class="hdlg" aria-label="${t('Photo')}"><div><p></p><button type="button" aria-label="${t('Close')}">×</button></div><img alt=""></dialog></section><div id="after-history" tabindex="-1"></div>` };
