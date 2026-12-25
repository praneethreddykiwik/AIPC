import { h } from './html.ts';
import type { Row } from './db.ts';
import { seal, mark, asset } from './web.ts';

/** An event's photo: one that ships with the site, or one the office added. */
export const eventPhoto = (e: Row) => !e.photo ? '' : e.photo.startsWith('/static/') ? asset(e.photo.slice(8)) : `/events/${e.id}/photo?v=${e.photo.slice(-12)}`;
/** A gallery photo: one that ships with the site, or one the office added. */
export const mediaPhoto = (m: Row) => m.photo.startsWith('/static/') ? asset(m.photo.slice(8)) : `/photo/${m.id}`;
/** The opening words of a longer message, cut at a word. */
export const short = (s: string) => { const p = s.split(/\n/)[0]; return p.length > 200 ? p.slice(0, 197).replace(/\s+\S*$/, '') + '…' : p };
/** The chairman's photo: the one the office uploaded, or else the portrait supplied with the design study. */
export const chairPhoto = (ch: Row, cls = 'small') => h`<img class="ph ${cls}" src="${ch.photo ? `/chairman/photo?v=${ch.id}` : '/static/art/chairman-clear-card.webp'}" alt="${ch.title}" width="680" height="726">`;

/** The four-step rings that fill up one by one. */
const ring = (r: number, c: string) => h`<circle cx="270" cy="270" r="${r}" fill="none" stroke="#E6E6DA" stroke-width="26"/><circle class="arc" cx="270" cy="270" r="${r}" stroke="${c}" pathLength="1" stroke-dasharray="1 2"/>`;
export const rings = () => h`<section class="rings"><div class="wrap"><div class="dial"><svg viewBox="0 0 540 540" aria-hidden="true">${ring(250, '#C8923F')}${ring(212, '#5E8F6B')}${ring(174, '#33505A')}${ring(136, '#214D3D')}</svg><div>${mark(180, 173)}</div></div>
<div><h2>Four steps to clear guidance</h2><ol>${[['#C8923F', 'You ask', 'Share your concern and tell us where you live. No account is needed.'], ['#5E8F6B', 'We find the right expert', 'A professional who understands your subject and your region.'], ['#33505A', 'They prepare an answer', 'In clear language, with links to official sources.'], ['#214D3D', 'Review', 'A second professional reviews it before it reaches you.']].map(([c, a, b]) => h`<li style="--c:${c}"><b>${a}</b><span>${b}</span></li>`)}</ol></div></div></section>`;
