import type { Db } from './db.ts';

const lessons = [
  ['constitution', '[Sample] What the Preamble promises', 'Four words that every later rule is measured against.', 4, `The Preamble is the opening page of the Constitution of India. The Constitution was adopted on 26 November 1949 and came into force on 26 January 1950.

## The four promises

- Justice: social, economic and political
- Liberty: of thought, expression, belief, faith and worship
- Equality: of status and of opportunity
- Fraternity: the dignity of each person, and the unity of the nation

## Try this

Choose one rule at your workplace. Which of the four promises does it help, and which does it forget?

A qualified person must check this sample before launch.`, 'Legislative Department https://legislative.gov.in'],
  ['policy', '[Sample] How a bill becomes a law', 'From the first reading to the President, in five steps.', 6, `Most bills can start in either House of Parliament. A money bill starts only in the Lok Sabha.

1. A member introduces the bill.
2. The House discusses it. It may send the bill to a committee, which can ask the public for views.
3. The House votes.
4. The other House does the same.
5. The President gives assent, and the bill becomes an Act.

## Where professionals can help

A committee often asks for written views. Short, clear evidence from real work is more useful than a slogan.

A qualified person must check this sample before launch.`, 'Parliament of India https://sansad.in'],
  ['communication', '[Sample] Write so that people can act', 'Say what to do first. Explain it after.', 5, `People read advice when they are worried. Make the next step easy to find.

1. Put the action in the first line.
2. Use one idea in each sentence.
3. Replace each legal or technical word, or explain it once.
4. End with who to call if it does not work.

## Try this

Take an email you sent this week. Cut it to half its length without losing a fact.`, ''],
  ['leadership', '[Sample] Run a meeting people want to join', 'A plan for 45 minutes that ends with names and dates.', 5, `Send one question before the meeting, not a list of topics.

- First 5 minutes: say what must be decided today.
- Next 25 minutes: ask the quietest person first.
- Next 10 minutes: decide. Say it aloud and write it down.
- Last 5 minutes: one name and one date for each task.

## Try this

At your next meeting, count how many people speak in the first ten minutes.`, ''],
];
const outside = [
  ['Legal aid (NALSA)', 'official', 'law', 'Legal representation at no charge for those who qualify. Your district office can help you apply.', 'No charge for those who qualify', 'https://nalsa.gov.in', '15100', 'Government service'],
  ['National Consumer Helpline', 'official', 'law', 'Complaints about a shop, a company or an online order.', 'No charge', 'https://consumerhelpline.gov.in', '1915', 'Government service'],
  ['Cyber crime helpline', 'official', 'other', 'Report online fraud. Call as soon as you can.', 'No charge', 'https://cybercrime.gov.in', '1930', 'Government service'],
  ['Udyam registration', 'official', 'business', 'Registration for micro, small and medium businesses.', 'No charge. Please do not pay an agent', 'https://udyamregistration.gov.in', '', 'Government service'],
  ['EPFO', 'official', 'work', 'Provident fund and pension for employees.', 'No charge', 'https://www.epfindia.gov.in', '', 'Government service'],
  ['[Sample] Evening law clinic', 'free', 'law', 'Shows how a community service would look. This is not a real clinic.', 'No charge', 'https://example.org', '', '[Sample] One helper is also an AIPC member'],
];
/** Samples for the finance team and phase 3. Runs once. */
export async function phaseThree(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('samples-6') ON CONFLICT DO NOTHING RETURNING key`)) return;
    const id = async (k: string) => (await t.one(`SELECT id FROM users WHERE email=$1`, [k + '@demo.test']))?.id as number | undefined;
    const anita = await t.one(`INSERT INTO users(email,name,phone,state,district,profession,languages,demo_note,show_name) VALUES('anita@demo.test','Anita G.','9000000000','Telangana','Hyderabad','Accountant','{English,Telugu}','Finance team. Matches payments and asks for refunds. Never sees questions.',true) ON CONFLICT(email) DO NOTHING RETURNING id`);
    if (anita) await t.q(`INSERT INTO grants(user_id,role,expires_at) VALUES($1,'finance',now()+interval '1 year')`, [anita.id]);
    const [sana, asha, priya, kiran] = await Promise.all(['sana', 'asha', 'priya', 'kiran'].map(id));
    for (const l of lessons) await t.q(`INSERT INTO lessons(topic,title,summary,minutes,body,sources,status) VALUES($1,$2,$3,$4,$5,$6,'live')`, l);
    for (const o of outside) await t.q(`INSERT INTO providers(name,kind,subject,what,cost,url,phone,conflict,checked,review_due,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'Sample entry. Check the number and website before launch.',now()+interval '6 months','live')`, o);
    const p = await t.one(`INSERT INTO policies(title,question,background,sources,closes_at,status) VALUES('[Sample] Paperwork for very small businesses','Which one form takes your clients the most time, and what would make it shorter?','This sample shows how a topic looks. AIPC chooses the real topics.

Very small businesses often fill in the same details for different offices. People disagree about the best change. Fewer forms save time, but offices also need enough detail to stop fraud.','Ministry of Micro, Small and Medium Enterprises https://msme.gov.in',now()+interval '60 days','open') RETURNING id`);
    if (priya) await t.q(`INSERT INTO evidence(policy_id,user_id,body,interest,status,by_id) VALUES($1,$2,'[Sample] New owners ask me about the address proof more than anything else. Many work from a rented room and do not know which paper counts. A short list of accepted papers would help.','I run a small business, so a shorter form would help me too.','shown',$3)`, [p!.id, priya, kiran ?? null]);
    if (sana) await t.q(`INSERT INTO mentors(user_id,subject,about,places,status,by_id) VALUES($1,'work','[Sample] I can help you plan your next step at work, prepare for an interview or lead your first team.',2,'approved',$2) ON CONFLICT DO NOTHING`, [sana, kiran ?? null]);
    if (asha) await t.q(`INSERT INTO companies(user_id,name,reg,job,kind,offer,status,public_note,by_id,decided_at,ends_at) VALUES($1,'[Sample] Example Print Works','SAMPLE-0001','Manager','tools','We can print leaflets for two community help days.','approved','Printing for two community help days',$2,now(),now()+interval '6 months') ON CONFLICT DO NOTHING`, [asha, kiran ?? null]);
    if (asha) await t.q(`INSERT INTO talks(author_id,title,subject,body,asker) VALUES($1,'[Sample] Is it normal to wait three months for the last salary?','work','I left my job in the spring. They say the last salary comes after an audit. What did you do when this happened to you?',true)`, [asha]);
    await t.q(`UPDATE posts SET signup=true,places=40 WHERE kind='event' AND starts_at>now() AND title='Starting a small business: open session'`);
  });
}
