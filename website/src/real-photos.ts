import type { Db } from './db.ts';

/** Photos and videos that AIPC shows on its official website, https://profcongress.in/?page_id=10576, checked on 26 December 2026. Names and places are from the same pages. Only the month is known for the women's dialogue. */
const photos: [file: string, title: string, album: string, on: string | null, caption: string][] = [
  ['dignity-group', 'Dignity at Exit: the panel and guests', 'Dignity at Exit', '2026-12-12', 'MCRHRD, Jubilee Hills, Hyderabad'],
  ['dignity-panel', 'The panel discussion on respect at work', 'Dignity at Exit', '2026-12-12', 'MCRHRD, Jubilee Hills, Hyderabad'],
  ['dignity-speaker', 'A speaker opens the discussion', 'Dignity at Exit', '2026-12-12', 'MCRHRD, Jubilee Hills, Hyderabad'],
  ['dignity-award', 'Thank you to the speakers', 'Dignity at Exit', '2026-12-12', 'MCRHRD, Jubilee Hills, Hyderabad'],
  ['tamil-nadu-hall', 'Tamil Nadu Annual Summit 2026', 'Tamil Nadu Summit', '2026-11-21', 'Sathyamurthy Bhavan, Chennai'],
  ['tamil-nadu-award', 'An award at the summit', 'Tamil Nadu Summit', '2026-11-21', 'Sathyamurthy Bhavan, Chennai'],
  ['tamil-nadu-team', 'Members at the Tamil Nadu summit', 'Tamil Nadu Summit', '2026-11-21', 'Sathyamurthy Bhavan, Chennai'],
  ['belonging-group', 'Book reading: Belonging', 'Jharkhand', '2026-11-16', 'Press Club, by the Jharkhand team'],
  ['think-stage', 'Think 2029: professional symposium', 'Jharkhand', '2026-11-11', 'Chanakya BNR, Ranchi'],
  ['think-lamp', 'Lighting the lamp at Think 2029', 'Jharkhand', '2026-11-11', 'Chanakya BNR, Ranchi'],
  ['think-hall', 'A full hall at Think 2029', 'Jharkhand', '2026-11-11', 'Chanakya BNR, Ranchi'],
  ['think-speaker', 'A speaker at Think 2029', 'Jharkhand', '2026-11-11', 'Chanakya BNR, Ranchi'],
  ['women-dialogue', 'Open dialogue on women’s empowerment', 'Women’s team', null, 'November 2026, by the women’s team'],
  ['chairman-welcome', 'Welcoming the new chairman', 'New chairman', '2026-10-15', 'Dialogue with Madhu Goud Yaskhi'],
  ['chairman-hall', 'The dialogue with the new chairman', 'New chairman', '2026-10-15', 'Professionals from across India'],
  ['chairman-speaks', 'Madhu Goud Yaskhi speaks to members', 'New chairman', '2026-10-15', 'Dialogue with the new chairman'],
];
const videos: [file: string, title: string, caption: string, id: string][] = [
  ['video-science', 'India’s scientific talent must help shape its future', 'Deepender Singh Hooda, October 2026', 'Pup3_F2fRSg'],
  ['video-work', 'Economic growth must benefit employees, too', 'Gurdeep Singh Sappal, October 2026', 'd3JvwX_3s-A'],
  ['video-education', 'Education, equality and opportunity for all', 'Rajendra Pal Gautam, October 2026', 'n7bRnw9pZiE'],
];

/** Runs once. The sample drawings are hidden, not deleted. */
export async function realPhotos(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('photos-1') ON CONFLICT DO NOTHING RETURNING key`)) return;
    await t.q(`UPDATE media SET published=false WHERE album='Sample album'`);
    // The first in the list is the newest, and the page shows the newest first.
    for (const [file, title, album, on, caption] of [...photos].reverse()) await t.q(`INSERT INTO media(kind,title,caption,album,taken_on,photo,published) VALUES('photo',$1,$2,$3,$4,$5,true)`, [title, caption, album, on, `/static/gallery/${file}.webp`]);
    for (const [file, title, caption, id] of [...videos].reverse()) await t.q(`INSERT INTO media(kind,title,caption,photo,url,published) VALUES('video',$1,$2,$3,$4,true)`, [title, caption, `/static/gallery/${file}.webp`, `https://www.youtube.com/watch?v=${id}`]);
  });
}
