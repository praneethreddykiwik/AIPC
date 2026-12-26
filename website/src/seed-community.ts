import type { Db } from './db.ts';
import { rules } from './config.ts';

/** Sample conversations for the open community. The writers are the demo people, and every title says [Sample]. Runs once. */
type Say = [who: string, body: string, answers?: Say[], thanks?: number];
const people: Record<string, string> = { ravi: 'Ravi K.', priya: 'Priya B.', sana: '', meera: '', arjun: '', asha: '', kiran: '', farhan: '', latha: '', dev: '' };
const talks: [title: string, room: string, who: string, body: string, answers: Say[], thanks: number][] = [
  ['[Sample] Returning to work after a long break. Where do I begin?', 'work', 'asha', 'I stopped working for four years to look after my mother. I want to return to software work, but every form asks about the gap. How did you explain a break like this, and what did you do first?', [
    ['sana', 'Say it in one plain line: you were caring for family, and now you are ready. Most people respect that. Then show one recent piece of work, even a small one.', [['asha', 'Thank you. A small project feels possible. I will start this weekend.', [['sana', 'That is a good first step. Share how it goes here, if you like.']], 2]], 5],
    ['meera', 'Tell three people you worked with before that you are looking. My second job came from an old colleague, not from a form.', [['priya', 'The same happened to me.']], 3],
  ], 6],
  ['[Sample] What do you wish you knew before opening your first shop?', 'business', 'priya', 'A friend is about to open a small stationery shop. What is one thing you learned late that would have saved you time or money?', [
    ['meera', 'Keep the shop money and the house money in two separate accounts from the first day. It makes everything after that easier.', [['ravi', 'And note every small expense. They add up faster than the rent.', [], 1]], 4],
    ['arjun', 'Read the rent agreement slowly, above all the part about notice and repairs. Ask for changes before you sign, not after.', [], 3],
  ], 4],
  ['[Sample] How can professionals help a government school nearby?', 'ideas', 'latha', 'Our local school has caring teachers but few outside visitors. If ten professionals could each give two hours a month, what would help the children most?', [
    ['farhan', 'A regular reading hour. Children wait for it when it is the same day every month.', [], 3],
    ['asha', 'Talks about different jobs. Many children have only met teachers and shopkeepers.', [['latha', 'I like this. A nurse, an electrician and an engineer could come on the same day.', [], 2]], 4],
  ], 5],
  ['[Sample] Learning to speak in meetings without fear', 'study', 'ravi', 'I know my work well, but I go quiet when ten people look at me. What small habit helped you to speak up?', [
    ['farhan', 'I write one sentence before the meeting and promise myself to say it in the first ten minutes. After that it becomes easier.', [], 4],
  ], 2],
  ['[Sample] Street lights on our road have been off for weeks', 'local', 'dev', 'Neighbours have each called once. How do you raise this together, so that it is noticed?', [], 1],
];
export async function sampleCommunity(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('community-1') ON CONFLICT DO NOTHING RETURNING key`)) return;
    const id: Record<string, number> = {};
    for (const [k, name] of Object.entries(people)) {
      const u = await t.one(`UPDATE users SET handle=CASE WHEN handle='' THEN CASE WHEN $2='' THEN name ELSE $2 END ELSE handle END, badge=true WHERE email=$1 RETURNING id`, [k + '@demo.test', name]);
      if (u) id[k] = u.id;
    }
    const all = Object.values(id); let ago = 0;
    const like = async (talk: number, who: number, n: number) => { for (const u of all.filter(x => x !== who).slice(0, n)) await t.q(`INSERT INTO thanks(talk_id,user_id) VALUES($1,$2)`, [talk, u]) };
    for (const [title, room, who, body, answers, n] of [...talks].reverse()) {
      if (!id[who]) continue;
      // Times go backwards from now, so the first conversation in the list above is the latest.
      const start = 60 * (talks.length - ago++) * 5; let after = 0;
      const put = async (w: number, text: string, parent: number | null, to: number | null, head = '', sub = '') => (await t.one(`INSERT INTO talks(author_id,title,subject,body,parent_id,reply_to,open,created_at) VALUES($1,$2,$3,$4,$5,$6,true,now()-make_interval(mins=>$7::int)) RETURNING id`, [w, head, sub, text, parent, to, start - after++ * 23]))!.id as number;
      const top = await put(id[who], body, null, null, title, room); await like(top, id[who], n);
      const add = async (l: Say[], to: number | null) => { for (const [w, text, next = [], k = 0] of l) if (id[w]) { const x = await put(id[w], text, top, to); await like(x, id[w], k); await add(next, x) } };
      await add(answers, null);
    }
  });
}

/** Only verified members reply, so the demo professionals become members and the visitor's two sample replies change. Runs once. */
export async function membersReply(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('members-reply') ON CONFLICT DO NOTHING RETURNING key`)) return;
    const id = async (k: string) => (await t.one(`SELECT id FROM users WHERE email=$1 AND demo_note<>''`, [k + '@demo.test']))?.id as number | undefined, anita = await id('anita') ?? null;
    for (const k of ['priya', 'meera', 'arjun', 'farhan', 'latha']) {
      const u = await id(k), m = u && await t.one(`INSERT INTO memberships(user_id,number,plan,starts_at,ends_at) VALUES($1,$2,'once',now()-interval '40 days',now()-interval '40 days'+make_interval(years=>$3)) ON CONFLICT(user_id) DO NOTHING RETURNING id`, [u, 'DEMO-M-C-' + k.toUpperCase(), rules.membershipYears]);
      if (m) await t.q(`INSERT INTO payments(membership_id,part,amount,due_at,paid_at,receipt,bank_ref,matched_by,matched_at) VALUES($1,1,$2,now()-interval '40 days',now()-interval '40 days',$3,$4,$5,now()-interval '38 days')`, [m.id, rules.fee, 'TEST-C-' + k.toUpperCase(), 'SAMPLE-C-' + k.toUpperCase(), anita]);
    }
    const asha = await id('asha'), priya = await id('priya'), sana = await id('sana');
    if (!asha || !priya) return;
    const moved = await t.one(`UPDATE talks SET author_id=$2 WHERE author_id=$1 AND open AND parent_id IS NOT NULL AND body='Talks about different jobs. Many children have only met teachers and shopkeepers.' RETURNING id`, [asha, priya]);
    if (moved) await t.q(`DELETE FROM thanks WHERE talk_id=$1 AND user_id=$2`, [moved.id, priya]);
    // A sample thank-you from a visitor, and the sample answer to it.
    const thanks = await t.one(`SELECT id FROM talks WHERE author_id=$1 AND open AND parent_id IS NOT NULL AND body='Thank you. A small project feels possible. I will start this weekend.'`, [asha]);
    if (thanks) { await t.q(`DELETE FROM talks WHERE reply_to=$1 AND author_id=$2 AND body='That is a good first step. Share how it goes here, if you like.'`, [thanks.id, sana]); await t.q(`DELETE FROM talks WHERE id=$1`, [thanks.id]) }
  });
}
