import type { Db } from './db.ts';

/** The December 2026 wording review: professional, subtle language, and no use of the word "free".
 *  Changes our own sample and event text that is already saved. Runs once, and leaves any text that the office has rewritten. */
const pairs: [table: 'guides' | 'posts' | 'providers' | 'companies', column: string, old: string, now: string][] = [
  ['guides', 'summary', 'What to write down, who to ask and which free registration to look at first.', 'What to write down, who to ask and which registration to look at first.'],
  ['guides', 'body', '## Free registration for small businesses', '## Registration for small businesses'],
  ['guides', 'body', 'It is free on the official website.', 'There is no charge on the official website.'],
  ['guides', 'body', 'Registration on the portal is free.', 'There is no charge to register on the portal.'],
  ['guides', 'body', 'you may be able to get free legal aid.', 'you may qualify for legal aid at no charge.'],
  ['guides', 'summary', 'ఏ ఉచిత నమో', 'ఏ నమో'],
  ['guides', 'body', '## చిన్న వ్యాపారాలకు ఉచిత నమోదు', '## చిన్న వ్యాపారాలకు నమోదు'],
  ['guides', 'body', 'అధికారిక వెబ్‌సైట్‌లో ఇది ఉచితం.', 'అధికారిక వెబ్‌సైట్‌లో రుసుము లేదు.'],
  ['guides', 'body', 'పోర్టల్‌లో నమోదు ఉచితం.', 'పోర్టల్‌లో నమోదుకు రుసుము లేదు.'],
  ['guides', 'body', 'మీకు ఉచిత న్యాయ సహాయం దొరకవచ్చు.', 'రుసుము లేకుండా న్యాయ సహాయానికి మీరు అర్హులు కావచ్చు.'],
  ['posts', 'body', 'Bring your questions about licences, money and first customers. Free and open to everyone.', 'Bring your questions about licences, finance and finding your first customers. Open to everyone.'],
  ['posts', 'body', 'A lawyer explains what to read before you sign. Free and open to everyone.', 'A lawyer explains what to read before you sign. Open to everyone.'],
  ['posts', 'body', 'A panel on treating people with respect when they leave a job. Vinod Subramanian, who heads the IT team of All India Professionals’ Congress, led the discussion.', 'A panel discussion on dignity and respect when people leave a job, led by Vinod Subramanian, who heads the IT team of All India Professionals’ Congress.'],
  ['posts', 'body', 'A live talk on the problems journalists face, and why independent media matters. Sheeba Aslam Fehmi and Apurva Bhardwaj spoke.', 'A live discussion on the challenges journalists face, and why independent media matters, with Sheeba Aslam Fehmi and Apurva Bhardwaj.'],
  ['providers', 'name', 'Free legal aid (NALSA)', 'Legal aid (NALSA)'],
  ['providers', 'what', 'Free lawyers for people who qualify.', 'Legal representation at no charge for those who qualify.'],
  ['providers', 'what', 'Shows how a free service would look.', 'Shows how a community service would look.'],
  ['providers', 'cost', 'Free for people who qualify', 'No charge for those who qualify'],
  ['providers', 'cost', 'Free. Do not pay an agent', 'No charge. Please do not pay an agent'],
  ['companies', 'offer', 'two free help days', 'two community help days'],
  ['companies', 'public_note', 'two free help days', 'two community help days'],
];
export async function newWords(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('words-3') ON CONFLICT DO NOTHING RETURNING key`)) return;
    for (const [table, column, old, now] of pairs) await t.q(`UPDATE ${table} SET ${column}=replace(${column},$1,$2) WHERE strpos(${column},$1)>0`, [old, now]);
    await t.q(`UPDATE questions SET title=$2 WHERE title=$1 AND ref LIKE 'DEMO-%'`, ['How do I get free legal aid in my district?', 'How do I apply for legal aid in my district?']);
    await t.q(`UPDATE providers SET cost='No charge' WHERE cost='Free'`);
  });
}
