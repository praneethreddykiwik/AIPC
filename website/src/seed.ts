import { membersReply, sampleCommunity } from './seed-community.ts';
import { realPhotos } from './real-photos.ts';
import { realEvents } from './real-events.ts';
import { newWords } from './new-words.ts';
import { phaseThree } from './seed-phase3.ts';
import { teluguGuides } from './seed-te.ts';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from './config.ts';
import type { Db } from './db.ts';
import { dropPhoto, savePhoto } from './media.ts';
import { ask, delegate, saveAnswer, review, find, checks } from './questions.ts';
import { startSession, loadUser } from './auth.ts';

/** Fictional people and questions. Guides are samples that a qualified person must check before launch. */
export async function seed(db: Db) {
  if (await db.one(`SELECT 1 FROM users LIMIT 1`)) return false;
  const chapters = [
    ['hyderabad', 'Hyderabad', 'district', 'Telangana', 'Hyderabad', '', 'For people who live or work in Hyderabad district.'],
    ['telangana-law', 'Telangana law', 'subject', 'Telangana', '', 'law', 'For lawyers, and for people with a legal question.'],
    ['telangana-business', 'Telangana business', 'subject', 'Telangana', '', 'business', 'For business owners, and for people starting out.'],
    ['telangana', 'Telangana state', 'state', 'Telangana', '', '', 'Looks after every place in Telangana that does not have its own chapter yet.'],
    ['national', 'National', 'national', '', '', '', 'Looks after states where a local team has not started yet.'],
  ];
  const cid: Record<string, number> = {};
  for (const c of chapters) cid[c[0]] = (await db.one(`INSERT INTO chapters(slug,name,level,state,district,subject,about) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, c))!.id;

  const people: [string, string, string, string, [string, string, string][]][] = [
    ['ravi', 'Ravi K.', 'Business owner', 'Hyderabad chapter head. Passes questions to experts.', [['head', 'hyderabad', ''], ['leader', '', '']]],
    ['meera', 'Meera S.', 'Accountant', 'Expert in business and tax. Writes answers.', [['expert', '', 'business'], ['expert', '', 'tax']]],
    ['arjun', 'Arjun P.', 'Lawyer', 'Expert in law and work. Writes answers.', [['expert', '', 'law'], ['expert', '', 'work']]],
    ['farhan', 'Farhan A.', 'Lawyer', 'Second reviewer. Checks every answer before it is sent.', [['reviewer', '', '']]],
    ['latha', 'Latha N.', 'Teacher or researcher', 'Verification team. Checks professionals.', [['verifier', '', '']]],
    ['kiran', 'Kiran D.', 'Architect or designer', 'Office team. Publishes guides, manages roles, handles complaints.', [['office', '', '']]],
    ['sana', 'Sana R.', 'Engineer', 'State and national head. Gets questions that nobody else took.', [['head', 'telangana', ''], ['head', 'national', '']]],
    ['asha', 'Asha R.', 'Software professional', 'Visitor. Asks questions and can become a member.', []],
  ];
  const users: Record<string, any> = {};
  for (const [k, name, prof, note, grants] of people) {
    const id = (await db.one(`INSERT INTO users(email,name,phone,state,district,profession,languages,demo_note) VALUES($1,$2,'9000000000','Telangana','Hyderabad',$3,'{English,Telugu}',$4) RETURNING id`, [`${k}@demo.test`, name, prof, note]))!.id;
    for (const [role, ch, sub] of grants) await db.q(`INSERT INTO grants(user_id,role,chapter_id,subject) VALUES($1,$2,$3,$4)`, [id, role, ch ? cid[ch] : null, sub]);
    users[k] = await loadUser(db, await startSession(db, id));
  }
  await db.q(`DELETE FROM sessions`);

  const guides = [
    ['Starting a home business in Telangana', 'business', 'What to write down, who to ask and which registration to look at first.', `You can often start small from home. Rules depend on what you do, your building and your local office.

## Before you start

1. Write down what you will do, where, and whether customers will visit.
2. Read your rental agreement or housing society rules. Some do not allow business use.
3. Look at the trade licence page of your local body. Ask the office in writing if your work is not listed.
4. Keep business money and personal money apart from the first day.

## Registration for small businesses

Udyam is the government registration for small businesses. There is no charge on the official website. You do not need to pay an agent.`, `Udyam registration https://udyamregistration.gov.in\nGreater Hyderabad Municipal Corporation https://www.ghmc.gov.in`],
    ['Papers you may need for GST registration', 'tax', 'How to find out if you must register, and what to keep ready.', `Not every business has to register for GST. The limit depends on your state, on whether you sell goods or services, and on how you sell.

## Check first

- Your total sales in the financial year
- Whether you sell goods, services or both
- Whether you sell to other states or through an online marketplace

## Papers people usually keep ready

- PAN
- Proof of the business address
- Bank account details
- Photo of the owner

Check the current limits and the full list on the official portal before you apply. There is no charge to register on the portal.`, `GST portal https://www.gst.gov.in`],
    ['What to check before you sign a rental agreement', 'law', 'Seven things to read, and what to keep, before you hand over a deposit.', `Read the whole agreement before you pay anything.

1. The names and addresses of both sides
2. The monthly rent and when it can go up
3. The deposit, and exactly when it comes back
4. Who pays for repairs, water and maintenance
5. How much notice each side must give
6. What happens if you leave early
7. Whether the agreement needs to be registered

## Keep proof

Pay the deposit by bank transfer. Take dated photos of every room on the day you move in and the day you move out.`, `National Legal Services Authority https://nalsa.gov.in`],
    ['Your landlord will not return your deposit', 'law', 'Simple steps to take before you think about going to court.', `Stay polite and keep everything in writing.

1. Find your agreement and proof that you paid the deposit.
2. Write to the landlord. Say the amount, the date you moved out and the date you expect it back.
3. If they say there is damage, ask for photos and bills.
4. If they still do not pay, ask a lawyer about a legal notice.

If you cannot pay for a lawyer, you may qualify for legal aid at no charge. Call 15100 or ask your District Legal Services Authority.`, `National Legal Services Authority https://nalsa.gov.in`],
    ['Read this before you leave your job', 'work', 'Notice period, last salary, provident fund and the letters to ask for.', `Look at your appointment letter first. It usually says how much notice you must give.

## Ask your employer for

- A relieving letter and an experience letter
- Your final settlement in writing
- Your last salary slips and Form 16

## Provident fund

You can move your provident fund to your new job instead of taking it out. Check that your phone number is linked on the EPFO website before you leave.`, `EPFO https://www.epfindia.gov.in`],
  ];
  for (const [t, s, sum, body, src] of guides) await db.q(`INSERT INTO guides(slug,title,subject,summary,body,sources,published) VALUES($1,$2,$3,$4,$5,$6,true)`, [t.toLowerCase().replace(/[^a-z0-9]+/g, '-'), t, s, sum, body, src]);

  const at = (days: number, hourUtc: number, min = 30) => { const d = new Date(Date.now() + days * 864e5); d.setUTCHours(hourUtc, min, 0, 0); return d.toISOString() };
  await db.q(`INSERT INTO posts(kind,title,body,place,starts_at,chapter_id,published) VALUES('event','Starting a small business: open session','Bring your questions about licences, finance and finding your first customers. Open to everyone.','[Venue to come], Hyderabad',$1,$3,true),('event','Rental agreements: questions and answers','A lawyer explains what to read before you sign. Open to everyone.','Online. [Link to come]',$2,$3,true),('update','[Sample] We are starting with Telangana','People anywhere in India can ask. Local teams open first in Telangana. Other states use the national team until their own team is ready.','',NULL,NULL,true)`, [at(18, 5), at(25, 10), cid.hyderabad]);

  // Three sample questions at different stages, made through the same rules as real ones.
  const mk = (name: string, body: string, subject: string, reuse = false) => ask(db, { name, email: name.toLowerCase().replace(/\W/g, '') + '@demo.test', phone: '9000000000', body, subject, state: 'Telangana', district: 'Hyderabad', language: 'English', reuse });
  await mk('Visitor One', 'Which papers do I need to start a partnership firm? My sister and I want to open a tailoring shop.', 'business');
  const b = await mk('Visitor Two', 'My landlord will not return my deposit. I moved out two months ago and he does not reply to my calls.', 'law');
  await delegate(db, users.ravi, (await find(db, b.ref))!, users.arjun.id, 'Please check what they can do without going to court.');
  const c = await mk('Visitor Three', 'What is the notice period if my work contract does not mention one? I have worked there for eight months.', 'work', true);
  await delegate(db, users.ravi, (await find(db, c.ref))!, users.arjun.id, '');
  await saveAnswer(db, users.arjun, (await find(db, c.ref))!, '[Sample text for the demo. A qualified expert will write the real answer.]\n\nIf your contract says nothing, start with the letters and policies your employer gave you.\n\n1. Look for a notice period in the staff policy or handbook.\n2. Ask the HR team in writing which rule they follow.\n3. Offer a reasonable date and keep a copy of your email.\n\nThis is general guidance, not a decision on your case.', '[Official labour page to be added]', true, true);
  await review(db, users.farhan, (await find(db, c.ref))!, true, checks.length, '');
  await more(db);
  await db.q(`DELETE FROM emails`);
  return true;
}

const samples = [['[Sample] Home visit day', 'home.webp'], ['[Sample] Chapter office', 'accounts.webp'], ['[Sample] Meet the experts', 'banyan.webp']];
/** Gives sample albums made before the new design the new paintings. Runs once, and touches only our own samples. */
async function newPictures(db: Db) {
  if (await db.one(`SELECT 1 FROM marks WHERE key='samples-3'`)) return;
  for (const [title, file] of samples) for (const m of await db.q(`SELECT id,photo FROM media WHERE title=$1 AND caption LIKE 'Sample drawing.%'`, [title])) {
    await db.q(`UPDATE media SET photo=$2 WHERE id=$1`, [m.id, await savePhoto(db, await readFile(join(config.root, 'public/art', file)))]);
    await dropPhoto(db, m.photo);
  }
  await db.q(`INSERT INTO marks VALUES('samples-3')`);
}

/** Samples for features added later. Runs once, and leaves everything else as it is. */
export async function more(db: Db) { await first(db); await team(db); await phaseTwo(db); await phaseThree(db); await realEvents(db); await newWords(db); await realPhotos(db); await oneRoleEach(db); await sampleCommunity(db); await membersReply(db) }
/**
 * One clear role for each demo person. Ravi is the member, Priya leads the Hyderabad chapter, Sana leads the state and the nation,
 * and the chairman has a view of his own. The two people change places, with everything sent to them, so no account is lost.
 */
async function oneRoleEach(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('roles-1') ON CONFLICT DO NOTHING RETURNING key`)) return;
    const id = async (k: string) => (await t.one(`SELECT id FROM users WHERE email=$1`, [k + '@demo.test']))?.id as number | undefined, head = await id('ravi'), member = await id('priya'), sana = await id('sana');
    if (head && member) {
      await t.q(`UPDATE users SET email='moving@demo.test' WHERE id=$1`, [head]);
      await t.q(`UPDATE users SET email='ravi@demo.test',name='Ravi K.',show_name=true WHERE id=$1`, [member]);
      await t.q(`UPDATE users SET email='priya@demo.test',name='Priya B.' WHERE id=$1`, [head]);
      for (const [table, col] of [['questions', 'email'], ['emails', 'to_email'], ['consents', 'email'], ['role_asks', 'email']]) await t.q(`UPDATE ${table} SET ${col}=CASE ${col} WHEN 'ravi@demo.test' THEN 'priya@demo.test' ELSE 'ravi@demo.test' END WHERE ${col} IN('ravi@demo.test','priya@demo.test')`);
      if (sana) await t.q(`UPDATE grants SET user_id=$2 WHERE user_id=$1 AND role='leader' AND ended_at IS NULL AND NOT EXISTS(SELECT 1 FROM grants WHERE user_id=$2 AND role='leader' AND ended_at IS NULL)`, [head, sana]);
    }
    const ch = await t.one(`INSERT INTO users(email,name,languages,demo_note) VALUES('chairman@demo.test','Madhu Goud Yaskhi','{English,Telugu}','Chairman.') ON CONFLICT(email) DO UPDATE SET demo_note=excluded.demo_note RETURNING id`);
    await t.q(`INSERT INTO grants(user_id,role,expires_at) SELECT $1,'chairman',now()+interval '1 year' WHERE NOT EXISTS(SELECT 1 FROM grants WHERE user_id=$1 AND role='chairman')`, [ch!.id]);
    for (const [k, note] of Object.entries({
      ravi: 'Verified member. Has paid the membership.', priya: 'Chapter head for Hyderabad. Passes questions to experts.', sana: 'State and national head. Follows results across India.', meera: 'Expert in business and tax. Writes answers.', arjun: 'Expert in law and work. Writes answers.',
      farhan: 'Second reviewer. Checks every answer before it is sent.', latha: 'Verification team. Checks professionals before they pay.', imran: 'Verification team. Decides appeals.', kiran: 'Office team. Guides, events, people and complaints.', asha: 'Visitor. Asks questions and can become a member.',
      nisha: 'Admin. Runs the control room.', dev: 'Support team. Helps people who are stuck.', anita: 'Finance team. Matches payments. Never sees questions.', chairman: 'Chairman. Follows the progress of everyone.',
    })) await t.q(`UPDATE users SET demo_note=$2 WHERE email=$1`, [k + '@demo.test', note]);
  });
}
/** Telugu drafts of the sample guides, and one old member who can confirm. */
async function phaseTwo(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('samples-5') ON CONFLICT DO NOTHING RETURNING key`)) return;
    for (const [slug, [title, summary, body]] of Object.entries(teluguGuides)) await t.q(`INSERT INTO guides(slug,title,subject,summary,body,sources,state,language,version_of,published) SELECT slug||'-te',$2,subject,$3,$4,sources,state,'Telugu',id,false FROM guides WHERE slug=$1 ON CONFLICT(slug) DO NOTHING`, [slug, title, summary, body]);
    const i = await t.one(`INSERT INTO imports(name,added_at) VALUES('[Sample] Old member list',now()) RETURNING id`);
    await t.q(`INSERT INTO old_members(import_id,email,number,name,starts_on,ends_on) VALUES($1,'arjun@demo.test','OLD-SAMPLE-1','Arjun P.',current_date-300,current_date+430)`, [i!.id]);
  });
}
/** People for the control room, appeals and member discussions. */
async function team(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('samples-4') ON CONFLICT DO NOTHING RETURNING key`)) return;
    const add = async (key: string, name: string, prof: string, note: string, roles: string[]) => {
      const u = await t.one(`INSERT INTO users(email,name,phone,state,district,profession,languages,demo_note,show_name) VALUES($1,$2,'9000000000','Telangana','Hyderabad',$3,'{English,Telugu}',$4,true) ON CONFLICT(email) DO UPDATE SET demo_note=excluded.demo_note RETURNING id`, [`${key}@demo.test`, name, prof, note]);
      for (const r of roles) await t.q(`INSERT INTO grants(user_id,role,expires_at) VALUES($1,$2,$3)`, [u!.id, r, ['admin', 'support', 'office'].includes(r) ? new Date(Date.now() + 365 * 864e5).toISOString() : null]);
      return u!.id as number;
    };
    await add('nisha', 'Nisha T.', 'Other', 'Main admin. Runs the control room, roles, settings and pauses.', ['admin']);
    await add('dev', 'Dev M.', 'Other', 'Support team. Follows every thread and helps people who are stuck.', ['support']);
    await add('imran', 'Imran V.', 'Teacher or researcher', 'Second verification person. Decides appeals.', ['verifier']);
    const priya = await add('priya', 'Priya B.', 'Business owner', 'Verified member. Takes part in member discussions.', []), sana = await t.one(`SELECT id FROM users WHERE email='sana@demo.test'`);
    let n = 1;
    for (const id of [priya, sana?.id].filter(Boolean)) {
      const m = await t.one(`INSERT INTO memberships(user_id,number,plan,starts_at,ends_at) VALUES($1,$2,'once',now(),now()+interval '2 years') ON CONFLICT(user_id) DO NOTHING RETURNING id`, [id, `DEMO-M-S${n++}`]);
      if (m) await t.q(`INSERT INTO payments(membership_id,part,amount,due_at,paid_at,receipt) VALUES($1,1,1000,now(),now(),$2)`, [m.id, `TEST-SAMPLE${n}`]);
    }
    const talk = async (who: number, title: string, subject: string, body: string, parent: number | null = null) => (await t.one(`INSERT INTO talks(author_id,title,subject,body,parent_id) VALUES($1,$2,$3,$4,$5) RETURNING id`, [who, title, subject, body, parent]))!.id as number;
    const a = await talk(priya, '[Sample] What do you tell people before their first rent agreement?', 'law', 'Many people ask me this after they have already paid. What is the one thing you ask them to check first?');
    if (sana) { await talk(sana.id, '', '', 'I ask them to find the line about notice. If it is missing, they should ask for it in writing before they pay.', a); await talk(sana.id, '[Sample] Simple record keeping for a new shop', 'business', 'A notebook with date, item, money in and money out is enough to start. What else do you ask new owners to write down?') }
  });
}
async function first(db: Db) {
  if (await db.one(`SELECT 1 FROM marks WHERE key='samples-2'`)) return newPictures(db);
  await db.q(`UPDATE guides SET reviewed_by='[Sample] Name and qualification to come', reviewed_at=now(), review_due=now()+interval '6 months' WHERE published AND review_due IS NULL`);
  await db.q(`UPDATE grants SET expires_at=now()+interval '1 year', credential='[Sample] Registration checked' WHERE role='expert' AND expires_at IS NULL`);
  await db.q(`INSERT INTO posts(kind,title,body,place,starts_at,published,sent_at) VALUES('event','[Sample] Know your rent agreement','About what to read before you sign. This shows how a past event looks.','Hyderabad',now()-interval '20 days',true,now())`);
  for (const [title, file] of samples) await db.q(`INSERT INTO media(kind,title,caption,album,taken_on,photo,published) VALUES('photo',$1,'Sample drawing. AIPC will add real photos.','Sample album',current_date,$2,true)`, [title, await savePhoto(db, await readFile(join(config.root, 'public/art', file)))]);
  await db.q(`INSERT INTO marks VALUES('samples-3')`);
  await db.q(`INSERT INTO marks VALUES('samples-2')`);
}
