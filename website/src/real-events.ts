import type { Db } from './db.ts';

/** Real events, checked on 26 December 2026. Midnight means that no time was announced.
 *  Photos: AIPC's official website. The Bihar card shows the 2024 Bharat Jodo Nyay Yatra (public domain, Wikimedia Commons), the Foundation Day card the first session in 1885. */
const site = (id: string) => `[Read more on the official website](https://profcongress.in/?${id})`;
const list: [title: string, at: string, place: string, photo: string, body: string][] = [
  ['Bihar yatra, planned by the Bihar Congress', '2027-01-19T00:00', 'Begusarai to Patna, Bihar', 'bihar-yatra', `The Bihar Congress plans to start this yatra in Begusarai on 19 January and end it in Patna after about a month and a half. It is a protest against the delimitation Bill.\n\nThe date was reported on 21 December 2026 and can still change. The photo is from the Bharat Jodo Nyay Yatra in 2024.\n\n[Read the news report](https://www.thehansindia.com/news/national/rahul-gandhi-to-join-bihar-congress-yatra-against-delimitation-bill-next-month-1154177)`],
  ['Congress Foundation Day', '2026-12-28T00:00', 'Across India', 'foundation-day', `The Indian National Congress was founded on 28 December 1885 in Bombay. Party offices mark the day every year.\n\nAsk your local Congress office about its programme. The photo shows the first session in 1885.`],
  ['Forests, Coal and Tribal Rights: The Battle for Ghunghuti', '2026-12-26T16:00', 'Online, on Zoom', 'ghunghuti', `Session 3 of Civil Society Speaks. Speakers and people from the area talk about tree clearing and coal mining in the Ghunghuti forest in Umaria district, Madhya Pradesh.\n\nThe Civil Society and Policy Research team of All India Professionals’ Congress runs this discussion. The joining details are on the official website.\n\n${site('p=11701')}`],
  ['Dignity at Exit: panel discussion', '2026-12-12T16:00', 'MCRHRD, Jubilee Hills, Hyderabad', 'dignity-at-exit', `A panel on treating people with respect when they leave a job. Vinod Subramanian, who heads the IT team of All India Professionals’ Congress, led the discussion.\n\n${site('p=11689')}`],
  ['Journalism and Press Freedom in Uttar Pradesh', '2026-12-03T20:30', 'Online, on X Spaces', 'press-freedom', `A live talk on the problems journalists face, and why independent media matters. Sheeba Aslam Fehmi and Apurva Bhardwaj spoke.\n\n${site('p=11655')}`],
  ['Tamil Nadu Annual Summit 2026', '2026-11-21T00:00', 'Sathyamurthy Bhavan, Chennai', 'tamil-nadu-summit', `The first annual summit of the Tamil Nadu team. It covered small businesses, higher education and trade. Chairman Madhu Goud Yaskhi presented a plan for small-business clinics in every district of the state.\n\n${site('p=11553')}`],
  ['Think 2029: professional symposium', '2026-11-11T13:00', 'Chanakya BNR, Ranchi', 'think-2029', `A meeting of professionals, held by the Jharkhand team of All India Professionals’ Congress.\n\n${site('page_id=11632')}`],
  ['Vote Bachao, Desh Bachao: national rally', '2026-11-01T00:00', 'Ramlila Maidan, New Delhi', 'vote-bachao', `All India Professionals’ Congress asked its members across India to join this rally about the right to vote.\n\n${site('p=11336')}`],
];

/** Runs once. The made-up events go, except one that is marked as a sample, because it shows how sign-up works. */
export async function realEvents(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('events-1') ON CONFLICT DO NOTHING RETURNING key`)) return;
    await t.q(`UPDATE posts SET published=false WHERE kind='event' AND title IN('Rental agreements: questions and answers','[Sample] Know your rent agreement')`);
    await t.q(`UPDATE posts SET title='[Sample] '||title WHERE kind='event' AND title='Starting a small business: open session'`);
    for (const [title, at, place, photo, body] of list) await t.q(`INSERT INTO posts(kind,title,body,place,starts_at,published,photo,sent_at) VALUES('event',$1,$2,$3,$4,true,$5,now())`, [title, body, place, new Date(at + ':00+05:30').toISOString(), `/static/events/${photo}.webp`]);
  });
}
