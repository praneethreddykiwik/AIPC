/* "The Congress Story": the film that plays as you scroll the Our story page.
   The pictures are in public/film. To put in the real film: npm run build:film -- path/to/film.mp4 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './config.ts';
import { h } from './html.ts';
import type { T } from './i18n.ts';

/** Year, title, story, and the second of the film where this part is on screen. AIPC still has to confirm the words, the dates and the rights to the pictures. */
export const scenes: [string, string, string, number][] = [
  ['Start', 'The Congress story', 'A walk through the years, from 1885 to today.', 3],
  ['1885', 'The first session', '72 people meet in Bombay.', 12],
  ['1892', 'Early leaders', 'Dadabhai Naoroji is elected to the British Parliament.', 18],
  ['1902', 'A new century', 'Lawyers, teachers and editors lead the sessions.', 27],
  ['1908', 'Swadeshi', 'People choose goods made in India.', 37],
  ['1917', 'Champaran', 'Gandhi stands with the indigo farmers of Bihar. Annie Besant leads the Congress.', 47],
  ['1920', 'Non-cooperation', 'Gandhi asks the country to stop working with British rule. Students, lawyers and workers join in.', 57],
  ['1925', 'The Kanpur session', 'Sarojini Naidu becomes the first Indian woman to lead the Congress.', 67],
  ['1934', 'After the Salt March', 'The civil disobedience that began with a walk to the sea in 1930 comes to an end. The demand for freedom does not.', 82],
  ['1940', 'The road to freedom', 'Maulana Azad leads the Congress for six years. In 1942 Gandhi tells the British to quit India.', 92],
  ['1947', 'Independence', 'India becomes independent. Jawaharlal Nehru is the first Prime Minister. Sardar Patel brings the princely states into one country.', 102],
  ['1949', 'A new republic', 'Dr. B. R. Ambedkar leads the group that drafts the Constitution. It is adopted on 26 November and gives every adult a vote.', 117],
  ['1959', 'Building the nation', 'New dams, steel plants and institutes are being built. Indira Gandhi becomes Congress President.', 132],
  ['1966', 'Indira Gandhi', 'She becomes India’s first woman Prime Minister.', 147],
  ['1978', 'A new start', 'Indira Gandhi leads the Congress again. Two years later she returns as Prime Minister.', 157],
  ['1991', 'Opening the economy', 'P. V. Narasimha Rao is Prime Minister. His finance minister, Dr. Manmohan Singh, opens the economy.', 172],
  ['2004', 'Dr. Manmohan Singh', 'An economist becomes Prime Minister. The next year brings the right to information.', 187],
  ['2010', 'The right to school', 'Education becomes a right for every child from 6 to 14, without a fee.', 202],
  ['2017', 'AIPC begins', 'Working professionals gain a platform of their own in the Congress. In December Rahul Gandhi becomes Congress President.', 207],
  ['Today', 'Sonia Gandhi', 'She led the Congress from 1998 to 2017, and again from 2019 to 2022.', 217],
  ['Today', 'Rahul Gandhi', 'He is Leader of the Opposition in the Lok Sabha.', 221],
  ['Today', 'Mallikarjun Kharge', 'He has been Congress President since 2022.', 226],
  ['Today', 'The story continues', 'Madhu Goud Yaskhi is Chairman of AIPC. The next chapter is yours to write.', 238],
];

/** frames: how many pictures there are. at: the picture for each scene. push: how far the camera moves into a still picture (0 for a real film). */
const film: { frames: number; at: number[]; push: number; v: string } = JSON.parse(readFileSync(join(config.root, 'public/film/film.json'), 'utf8'));

/** Without scripts, or with less movement, this is a plain row of pictures with their stories. */
export const historyFilm = (t: T) => { if (film.at.length !== scenes.length) throw new Error('The scenes in src/film.ts changed. Run npm run build:film again.'); return h`<section class="film" id="film" aria-labelledby="film-h" data-frames="${film.frames}" data-at="${film.at.join(' ')}" data-push="${film.push}" data-v="${film.v}"><div class="fstick"><canvas aria-hidden="true" hidden></canvas>
<div class="wrap fhead"><p class="kick">${t('Our story')}</p><h2 id="film-h">${t('The Congress story')}</h2></div><p class="fyear" aria-hidden="true" hidden>1885</p>
<ol class="fscenes" tabindex="0" aria-labelledby="film-h">${scenes.map(([y, a, b], i) => h`<li><img src="/static/film/s/${film.at[i]}.webp?v=${film.v}" alt="" width="720" height="402" loading="lazy"><div class="fcap"><b>${t(y)}</b><h3>${t(a)}</h3><p>${t(b)}</p></div></li>`)}</ol>
<div class="wrap frail" hidden><nav aria-label="${t('Choose a year')}">${scenes.map(([y, a], i) => h`<button type="button"><span>${i && scenes[i - 1][0] === y ? '•' : t(y)}</span><span class="vh">: ${t(a)}</span></button>`)}</nav><i class="fbar"></i><a class="fskip" href="#after-film">${t('Skip the film')}</a></div></div></section>
<div class="fnote" id="after-film" tabindex="-1"><div class="wrap"><a class="btn line" href="/leaders">${t('Leaders')}</a><small>${t('Pictures from the reference film. AIPC must confirm the dates and rights before launch.')}</small></div></div>` };
