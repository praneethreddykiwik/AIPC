import type { Db, Q, Row } from './db.ts';
import { config, rules } from './config.ts';
import { sendEmail } from './email.ts';
import { has, headOf, questionKey, type User } from './auth.ts';
import { may } from './access.ts';
import { pausedFor } from './settings.ts';
import { draftMark, redact } from './assist.ts';

/** A problem the person can fix. Shown to them as written. */
export class Oops extends Error { code: number; constructor(m: string, code = 400) { super(m); this.code = code } }
const gone = () => new Oops('Someone has already moved this question on. Open it again to see where it is now.', 409);

export const statusText: Record<string, string> = { new: 'Received', assigned: 'With an expert', waiting: 'We need a reply from you', review: 'Being checked', answered: 'Answer ready', solved: 'Solved', closed: 'Closed' };
export const teamStatus: Record<string, string> = { new: 'New', assigned: 'With an expert', waiting: 'Waiting for the visitor', review: 'Waiting for review', answered: 'Answered', solved: 'Solved', closed: 'Closed' };
export const openLink = (ref: string) => '/q/' + questionKey(ref);

const danger = /\b(suicid\w*|kill (me|myself|him|her|us)|(he|she|they|husband|wife|someone) (is|are) (beating|hitting|attacking)|(hit|hits|hitting|beat|beats|beating|attacked|attacks|attacking|choked|choking|abuses|abusing|raped) (me|us|my (mother|sister|child|children|son|daughter|wife|kids?))|afraid for my life|(want|going|threatening) to kill|end my life|going to die|bleeding|rape\w*|kidnap\w*|acid attack|threat\w* to kill|domestic violence|on fire|unconscious|can(no|')?t breathe)\b|ఆత్మహత్య|చంపుతా|अत्महत्या|आत्महत्या/i;
export const soundsUrgent = (t: string) => danger.test(t);
export const hasIdNumber = (t: string) => /(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}(?:[ -]?\d{4})?(?!\d)/.test(t);

/** Keeps the exact words a person agreed to, and when. */
export const agree = (t: Q, email: string, kind: string, wording: string, ref = '') => t.q(`INSERT INTO consents(email,kind,wording,ref) VALUES($1,$2,$3,$4)`, [email, kind, wording, ref]);
async function log(t: Q, qid: number, actor: number | null, type: string, note = '', pub = false) {
  await t.q(`INSERT INTO events(question_id,actor_id,type,note,public,chapter_id) VALUES($1,$2,$3,$4,$5,(SELECT chapter_id FROM questions WHERE id=$1))`, [qid, actor, type, note, pub]);
}
async function tellHeads(t: Q, chapterId: number, subject: string, body: string, ref: string) {
  for (const u of await t.q(`SELECT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='head' AND g.chapter_id=$1 AND g.ended_at IS NULL`, [chapterId])) await sendEmail(t, u.email, subject, body, '/team/inbox/' + ref, 'Open the question');
}

/** Mandal first when we know it, then district, then subject, then state, then national. Only chapters that are open and have a head. */
async function route(t: Q, state: string, district: string, subject: string, mandal = '') {
  const r = await t.one(`SELECT c.* FROM chapters c WHERE c.open AND EXISTS(SELECT 1 FROM live_grants g WHERE g.role='head' AND g.chapter_id=c.id AND g.ended_at IS NULL)
    AND ((level='mandal' AND $4<>'' AND state=$1 AND lower(district)=lower($2) AND lower(mandal)=lower($4)) OR (level='district' AND state=$1 AND lower(district)=lower($2)) OR (level='subject' AND state=$1 AND subject=$3) OR (level='state' AND state=$1) OR level='national')
    ORDER BY array_position(ARRAY['mandal','district','subject','state','national'],level) LIMIT 1`, [state, district, subject, mandal]);
  if (!r) throw new Oops('No team can take questions right now. Please use the guides under Read a guide.', 503);
  return r;
}

export type Ask = { name: string; email: string; phone: string; body: string; subject: string; state: string; district: string; language: string; reuse: boolean; mandal?: string; /** Show it to members, without private details. */ share?: boolean; userId?: number };
export const shareWording = 'Members can read my question and reply. They do not see my name or contact details.';
export async function ask(db: Db, a: Ask) {
  return db.tx(async t => {
    const stop = await pausedFor(t, a.state, a.subject);
    if (stop) throw new Oops(stop.message, 503);
    const c = await route(t, a.state, a.district, a.subject, a.mandal);
    const ref = (config.demo ? 'DEMO-' : 'AIPC-') + String((await t.one(`SELECT nextval('ref_seq') n`))!.n).padStart(4, '0');
    const first = a.body.split(/(?<=[.?!।])\s|\n/)[0].trim(), title = first.length > 90 ? first.slice(0, 87).replace(/\s+\S*$/, '') + '…' : first;
    const q = (await t.one(`INSERT INTO questions(ref,name,email,phone,title,subject,state,district,language,urgent,reuse_ok,chapter_id,due_at,mandal) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now()+make_interval(hours=>$13),$14) RETURNING *`,
      [ref, a.name, a.email, a.phone, title, a.subject, a.state, a.district, a.language, soundsUrgent(a.body), a.reuse, c.id, rules.hoursToAssign, a.mandal ?? '']))!;
    await t.q(`INSERT INTO messages(question_id,side,kind,body) VALUES($1,'visitor','question',$2)`, [q.id, a.body]);
    await agree(t, a.email, 'Answering my question', 'I agree that AIPC may use these details to answer my question.', ref);
    if (a.reuse) await agree(t, a.email, 'Helping others', 'Optional: my answer may help others after my personal details are removed.', ref);
    // The community may talk about it while the expert works. An urgent question never goes there.
    if (a.share && !q.urgent) {
      const known = [a.name], short = redact(title, known);
      await t.q(`INSERT INTO talks(title,subject,author_id,body,question_id,asker) VALUES($1,$2,$3,$4,$5,true)`, [short, a.subject, a.userId ?? null, redact(a.body, known), q.id]);
      await agree(t, a.email, 'Shown to members', shareWording, ref);
    }
    await log(t, q.id, null, 'received', `Sent to the ${c.name} team`, true);
    await sendEmail(t, a.email, `We received your question (${ref})`, `Hello ${a.name},\n\nThank you for trusting us with your concern. Your reference is ${ref}.\n\nThe ${c.name} team will find the right professional for you. A second professional reviews every answer before we send it. We will email you as soon as it is ready.\n\nIf you are in danger, call 112 now. Do not wait for our reply.`, openLink(ref), 'See your question');
    await tellHeads(t, c.id, `New question ${ref}${q.urgent ? ' (may be urgent)' : ''}`, `A new question is waiting for the ${c.name} team.`, ref);
    return q;
  });
}

export const find = (db: Q, ref: string) => db.one(`SELECT q.*, c.name chapter, c.level chapter_level, u.name expert FROM questions q JOIN chapters c ON c.id=q.chapter_id LEFT JOIN users u ON u.id=q.expert_id WHERE q.ref=$1`, [ref]);
export const thread = (db: Q, id: number) => db.q(`SELECT 'message' t, side, kind, body, sources, created_at, id FROM messages WHERE question_id=$1 UNION ALL SELECT 'event', '', type, note, '', created_at, id FROM events WHERE question_id=$1 AND public ORDER BY created_at, id`, [id]);
export const isHeadFor = (u: User | null, q: Row) => !!u && headOf(u).includes(q.chapter_id);
/** Same person must never ask, answer and check one question. */
const own = (u: User, q: Row) => u.email === q.email;
/** The head of this team, or the support team stepping in. Nobody handles their own question. */
const handles = (u: User, q: Row) => { if (own(u, q)) throw new Oops('You cannot handle your own question.', 403); if (!isHeadFor(u, q) && !may(u, 'threads')) throw new Oops('This question belongs to another team.', 403) };

export async function experts(db: Q, subject: string) {
  return db.q(`SELECT u.id, u.name, u.email, u.available, string_agg(DISTINCT g.subject, ',') subjects, bool_or(g.subject=$1) fits, (SELECT count(*)::int FROM questions q WHERE q.expert_id=u.id AND q.status IN('assigned','waiting')) open
    FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='expert' AND g.ended_at IS NULL GROUP BY u.id ORDER BY fits DESC, available DESC, open, u.name`, [subject]);
}

export async function delegate(db: Db, u: User, q: Row, expertId: number, note: string, quiet = false) {
  handles(u, q);
  const e = (await experts(db, q.subject)).find(x => x.id === expertId);
  const self = expertId === u.id && isHeadFor(u, q);
  if (!e && !self) throw new Oops('Choose an approved expert.');
  if (e && !e.available && !self) throw new Oops(`${e.name} is not taking questions now. Choose someone else.`);
  if (e && !self && !e.fits && q.subject !== 'other') throw new Oops(`${e.name} is not approved for this subject. Choose someone else.`);
  if (e && !self && e.open >= rules.mostOpen && q.expert_id !== e.id) throw new Oops(`${e.name} already has ${e.open} open questions. Choose someone else.`);
  if ((e?.email ?? u.email) === q.email) throw new Oops('A person cannot answer their own question.');
  await db.tx(async t => {
    const r = await t.one(`UPDATE questions SET status='assigned', expert_id=$2, head_note=$3, due_at=now()+make_interval(hours=>$4), updated_at=now() WHERE id=$1 AND status IN('new','assigned') RETURNING id`, [q.id, expertId, note, rules.hoursToAnswer]);
    if (!r) throw gone();
    await t.q(`DELETE FROM answers WHERE question_id=$1 AND status='draft' AND author_id<>$2`, [q.id, expertId]);
    await t.q(`UPDATE answers SET author_id=$2, status='draft' WHERE question_id=$1 AND status='returned'`, [q.id, expertId]);
    await log(t, q.id, u.id, 'delegated', `Passed to ${self ? u.name : e!.name}`);
    await log(t, q.id, u.id, 'with_expert', 'A professional is working on your answer', true);
    if (!quiet) await sendEmail(t, self ? u.email : e!.email, `Question ${q.ref} is yours to answer`, `The ${q.chapter} team passed you a question.${note ? `\n\nNote: ${note}` : ''}`, '/team/answers/' + q.ref, 'Write the answer');
    await sendEmail(t, q.email, `A professional is working on ${q.ref}`, `Hello ${q.name},\n\nYour question is now with a professional who understands this subject. We will write to you as soon as your answer is ready.`, openLink(q.ref), 'See your question');
  });
}

export async function acknowledge(db: Db, u: User, q: Row) {
  if (!isHeadFor(u, q)) throw new Oops('This question belongs to another team.', 403);
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET due_at=now()+make_interval(hours=>$2), updated_at=now() WHERE id=$1 AND status='new' RETURNING id`, [q.id, rules.hoursToAssign])) throw gone();
    await log(t, q.id, u.id, 'acknowledged', 'The team has seen your question', true);
  });
}

export async function moveChapter(db: Db, u: User, q: Row, chapterId: number, why: string) {
  handles(u, q);
  if (!why) throw new Oops('Say why you are passing it on.');
  const c = await db.one(`SELECT * FROM chapters WHERE id=$1 AND open AND EXISTS(SELECT 1 FROM live_grants g WHERE g.role='head' AND g.chapter_id=$1 AND g.ended_at IS NULL)`, [chapterId]);
  if (!c || c.id === q.chapter_id) throw new Oops('Choose another team.');
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET chapter_id=$2, status='new', expert_id=NULL, bundle_id=NULL, due_at=now()+make_interval(hours=>$3), updated_at=now() WHERE id=$1 AND (status='new' OR ($4 AND status='assigned')) RETURNING id`, [q.id, c.id, rules.hoursToAssign, !isHeadFor(u, q)])) throw gone();
    await log(t, q.id, u.id, 'moved', why);
    await log(t, q.id, u.id, 'moved_public', `Passed to the ${c.name} team`, true);
    await tellHeads(t, c.id, `Question ${q.ref} was passed to you`, `Reason: ${why}`, q.ref);
  });
}

export async function cannotHelp(db: Db, u: User, q: Row, body: string) {
  if (!isHeadFor(u, q)) throw new Oops('This question belongs to another team.', 403);
  if (body.length < 20) throw new Oops('Tell the person why AIPC cannot help and where they can go instead.');
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET status='closed', updated_at=now() WHERE id=$1 AND status='new' RETURNING id`, [q.id])) throw gone();
    await t.q(`INSERT INTO messages(question_id,side,kind,body) VALUES($1,'aipc','cannot',$2)`, [q.id, body]);
    await log(t, q.id, u.id, 'closed', 'AIPC could not help with this one', true);
    await sendEmail(t, q.email, `About your question ${q.ref}`, `Hello ${q.name},\n\nWe are sorry that we are unable to help with this question ourselves. We have noted where you can find the right support.`, openLink(q.ref), 'Read our reply');
  });
}

/** A sent answer turned out to be wrong. The person is told at once, and a new answer goes through the same checks. */
export async function correct(db: Db, u: User, q: Row, why: string) {
  if (!isHeadFor(u, q)) throw new Oops('This question belongs to another team.', 403);
  if (why.length < 10) throw new Oops('Say what is wrong with the answer. The next expert reads this.');
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET status='new', expert_id=NULL, bundle_id=NULL, head_note=$2, due_at=now()+make_interval(hours=>$3), updated_at=now() WHERE id=$1 AND status IN('answered','solved') RETURNING id`, [q.id, why, rules.hoursToAssign])) throw gone();
    await log(t, q.id, u.id, 'corrected', why);
    await log(t, q.id, u.id, 'correcting', 'We found a problem with our answer. Please wait for the new one before you act on it.', true);
    await t.q(`INSERT INTO audit(actor_id,action,target,reason) VALUES($1,'corrected answer',$2,$3)`, [u.id, q.ref, why]);
    await sendEmail(t, q.email, `Please wait: we are correcting our answer (${q.ref})`, `Hello ${q.name},\n\nWe found a problem with the answer we sent you. Please do not act on it. A professional is writing a new one, and a second person will check it.`, openLink(q.ref), 'See your question');
  });
}

const mustBeExpert = (u: User, q: Row) => { if (q.expert_id !== u.id || own(u, q) || !(has(u, 'expert') || isHeadFor(u, q))) throw new Oops('This question is not assigned to you.', 403) };
export async function saveAnswer(db: Db, u: User, q: Row, body: string, src: string, send: boolean, promises: boolean) {
  mustBeExpert(u, q);
  if (send && body.length < 40) throw new Oops('Write a fuller answer before sending it for review.');
  if (send && body.includes(draftMark)) throw new Oops('Change the starting point so that it fits this person, then delete its first line.');
  if (send && !promises) throw new Oops('Tick both statements before sending it for review.');
  await db.tx(async t => {
    const r = send ? await t.one(`UPDATE questions SET status='review', updated_at=now() WHERE id=$1 AND status='assigned' AND expert_id=$2 RETURNING id`, [q.id, u.id]) : await t.one(`SELECT id FROM questions WHERE id=$1 AND status IN('assigned','waiting') AND expert_id=$2 FOR UPDATE`, [q.id, u.id]);
    if (!r) throw gone();
    const st = send ? 'submitted' : 'draft';
    const done = await t.one(`UPDATE answers SET body=$2,sources=$3,status=$4,updated_at=now() WHERE question_id=$1 AND status IN('draft','returned') RETURNING id`, [q.id, body, src, st]);
    if (!done) await t.q(`INSERT INTO answers(question_id,author_id,body,sources,status) VALUES($1,$2,$3,$4,$5)`, [q.id, u.id, body, src, st]);
    if (send) {
      await t.q(`UPDATE parts SET status='closed',updated_at=now() WHERE question_id=$1 AND status='asked'`, [q.id]);
      await log(t, q.id, u.id, 'review', 'A second person is checking your answer', true);
      for (const r of await t.q(`SELECT DISTINCT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='reviewer' AND g.ended_at IS NULL AND u.id<>$1 AND u.email<>$2 AND NOT EXISTS(SELECT 1 FROM parts p WHERE p.question_id=$3 AND p.user_id=u.id AND p.status='sent')`, [u.id, q.email, q.id])) await sendEmail(t, r.email, `An answer to ${q.ref} is ready to check`, 'Please read it against its sources.', '/team/review/' + q.ref, 'Check the answer');
    }
  });
}
export async function askVisitor(db: Db, u: User, q: Row, body: string) {
  mustBeExpert(u, q);
  if (body.length < 5) throw new Oops('Write the question you want to ask.');
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET status='waiting', updated_at=now() WHERE id=$1 AND status='assigned' AND expert_id=$2 RETURNING id`, [q.id, u.id])) throw gone();
    await t.q(`INSERT INTO messages(question_id,side,kind,body) VALUES($1,'aipc','clarify',$2)`, [q.id, body]);
    await sendEmail(t, q.email, `We need one more detail (${q.ref})`, `Hello ${q.name},\n\nThe professional working on your question asked you something. Please reply so that they can continue.`, openLink(q.ref), 'Reply');
  });
}
export async function giveBack(db: Db, u: User, q: Row, why: string) {
  mustBeExpert(u, q);
  if (!why) throw new Oops('Say why you are returning it.');
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET status='new', expert_id=NULL, bundle_id=NULL, due_at=now()+make_interval(hours=>$2), updated_at=now() WHERE id=$1 AND status='assigned' AND expert_id=$3 RETURNING id`, [q.id, rules.hoursToAssign, u.id])) throw gone();
    await log(t, q.id, u.id, 'returned_to_head', why);
    await tellHeads(t, q.chapter_id, `${q.ref} came back to you`, `Reason: ${why}`, q.ref);
  });
}

/** People who can add a part: approved experts, never the lead or the person who asked. */
export const helpers = async (db: Q, q: Row) => (await experts(db, q.subject)).filter(e => e.id !== q.expert_id && e.email !== q.email);
export const partsOf = (db: Q, id: number) => db.q(`SELECT p.*, u.name FROM parts p JOIN users u ON u.id=p.user_id WHERE question_id=$1 ORDER BY p.id`, [id]);
export async function invite(db: Db, u: User, q: Row, who: number, ask: string) {
  if (own(u, q) || !(isHeadFor(u, q) || (q.expert_id === u.id && has(u, 'expert')))) throw new Oops('Only the head or the lead expert can do this.', 403);
  if (ask.length < 10) throw new Oops('Write what you want them to add.');
  const e = (await helpers(db, q)).find(x => x.id === who);
  if (!e) throw new Oops('Choose an approved expert.');
  if (!e.available) throw new Oops(`${e.name} is not taking questions now. Choose someone else.`);
  await db.tx(async t => {
    if (!await t.one(`SELECT 1 FROM questions WHERE id=$1 AND status IN('assigned','waiting') AND expert_id IS NOT NULL AND expert_id<>$2 FOR UPDATE`, [q.id, who])) throw gone();
    if (!await t.one(`INSERT INTO parts(question_id,user_id,by_id,ask) VALUES($1,$2,$3,$4) ON CONFLICT(question_id,user_id) DO UPDATE SET ask=excluded.ask,by_id=excluded.by_id,status='asked',updated_at=now() WHERE parts.status<>'asked' RETURNING id`, [q.id, who, u.id, ask])) throw new Oops(`${e.name} already has this request.`, 409);
    await log(t, q.id, u.id, 'invited', `Asked ${e.name} to add a part`);
    await sendEmail(t, e.email, `Please add your part to ${q.ref}`, `Another professional leads this question. They need what you know.\n\n${ask}`, '/team/help/' + q.ref, 'Write your part');
  });
}
/** The question is open to a helper only while the lead still works on it. */
export async function partFor(db: Q, u: User, q: Row) {
  const p = has(u, 'expert') && !own(u, q) && ['assigned', 'waiting'].includes(q.status) && q.expert_id !== u.id ? await db.one(`SELECT * FROM parts WHERE question_id=$1 AND user_id=$2 AND status IN('asked','sent')`, [q.id, u.id]) : null;
  if (!p) throw new Oops('This question is not open to you.', 403);
  return p;
}
export async function savePart(db: Db, u: User, q: Row, body: string, src: string, no: boolean) {
  const p = await partFor(db, u, q);
  if (body.length < (no ? 5 : 20)) throw new Oops(no ? 'Say why you cannot help with this.' : 'Write a little more.');
  await db.tx(async t => {
    if (!await t.one(`SELECT 1 FROM questions WHERE id=$1 AND status IN('assigned','waiting') AND expert_id=$2 FOR UPDATE`, [q.id, q.expert_id])) throw gone();
    await t.q(`UPDATE parts SET body=$2,sources=$3,status=$4,updated_at=now() WHERE id=$1`, [p.id, body, no ? '' : src, no ? 'declined' : 'sent']);
    await log(t, q.id, u.id, no ? 'part_no' : 'part', no ? 'Could not add a part' : 'Added a part for the lead expert');
    const l = await t.one(`SELECT email FROM users WHERE id=$1`, [q.expert_id]);
    if (l?.email) await sendEmail(t, l.email, no ? `${u.name} cannot help with ${q.ref}` : `${u.name} added a part to ${q.ref}`, no ? `They wrote: ${body}` : 'Read it and use what fits in your answer.', '/team/answers/' + q.ref, 'Open your answer');
  });
}

export const checks = ['It answers the question', 'The facts match the sources', 'It is right for this place', 'It is clear and respectful', 'It contains no private details', 'It stays within our limits'];
/** Someone who wrote a part of the answer cannot be the second person who checks it. */
export const helped = async (db: Q, id: number, who: number) => !!await db.one(`SELECT 1 FROM parts WHERE question_id=$1 AND user_id=$2 AND body<>'' AND status<>'declined'`, [id, who]);
export async function review(db: Db, u: User, q: Row, ok: boolean, ticked: number, note: string) {
  if (!has(u, 'reviewer')) throw new Oops('Only second reviewers can do this.', 403);
  const a = await db.one(`SELECT * FROM answers WHERE question_id=$1 AND status='submitted'`, [q.id]);
  if (!a) throw gone();
  if (a.author_id === u.id || own(u, q) || await helped(db, q.id, u.id)) throw new Oops('You cannot check your own answer or question.', 403);
  if (ok && ticked < checks.length) throw new Oops('Finish all six checks before you approve.');
  if (!ok && !note) throw new Oops('Tell the expert what to change.');
  await db.tx(async t => {
    if (!await t.one(`UPDATE answers SET status=$2, reviewer_id=$3, review_note=$4, updated_at=now() WHERE id=$1 AND status='submitted' RETURNING id`, [a.id, ok ? 'approved' : 'returned', u.id, note])) throw gone();
    await t.q(`UPDATE questions SET status=$2, updated_at=now(), due_at=CASE WHEN $2='assigned' THEN now()+make_interval(hours=>$3) ELSE due_at END WHERE id=$1`, [q.id, ok ? 'answered' : 'assigned', rules.hoursToAnswer]);
    if (ok) {
      await t.q(`INSERT INTO messages(question_id,side,kind,body,sources) VALUES($1,'aipc','answer',$2,$3)`, [q.id, a.body, a.sources]);
      await log(t, q.id, u.id, 'approved', 'Checked by a second person');
      await sendEmail(t, q.email, `Your answer is ready (${q.ref})`, `Hello ${q.name},\n\nA professional has answered your question and a second person has checked it. Please read it when you have a moment, and tell us whether it helped you.`, openLink(q.ref), 'Read your answer');
    } else {
      await log(t, q.id, u.id, 'sent_back', note);
      const e = await t.one(`SELECT email FROM users WHERE id=$1`, [a.author_id]);
      await sendEmail(t, e!.email, `Please change your answer to ${q.ref}`, `The second reviewer wrote: ${note}`, '/team/answers/' + q.ref, 'Open the answer');
      await release(t, a.author_id, null, 'The expert can no longer answer');
    }
  });
}

export const isMember = async (db: Q, email: string) => !!await db.one(`SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id WHERE u.email=$1 AND m.ends_at>now() AND NOT EXISTS(SELECT 1 FROM payments p WHERE p.membership_id=m.id AND p.paid_at IS NULL AND p.due_at<now())`, [email]);
export async function visitorReply(db: Db, q: Row, body: string) {
  if (body.length < 2) throw new Oops('Write your reply first.');
  await db.tx(async t => {
    // If the expert has left since asking, the reply goes back to the head.
    const r = await t.one(`UPDATE questions SET status=CASE WHEN expert_id IS NULL THEN 'new' ELSE 'assigned' END, due_at=now()+make_interval(hours=>CASE WHEN expert_id IS NULL THEN $3::int ELSE $2::int END), updated_at=now() WHERE id=$1 AND status='waiting' RETURNING expert_id, chapter_id`, [q.id, rules.hoursToAnswer, rules.hoursToAssign]);
    if (!r) throw gone();
    await t.q(`INSERT INTO messages(question_id,side,kind,body) VALUES($1,'visitor','reply',$2)`, [q.id, body]);
    if (!r.expert_id) return tellHeads(t, r.chapter_id, `The visitor replied to ${q.ref}`, 'The first expert is no longer available. Please choose another.', q.ref);
    const e = await t.one(`SELECT email FROM users WHERE id=$1`, [r.expert_id]);
    await sendEmail(t, e!.email, `The visitor replied to ${q.ref}`, 'You can continue with your answer.', '/team/answers/' + q.ref, 'Open the question');
  });
}
export async function solved(db: Db, q: Row) {
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET status='solved', updated_at=now() WHERE id=$1 AND status='answered' RETURNING id`, [q.id])) throw gone();
    await log(t, q.id, null, 'solved', 'You told us this solved your problem', true);
  });
}
export async function needMore(db: Db, q: Row, body: string) {
  if (body.length < 5) throw new Oops('Tell us what is still not clear.');
  if (hasIdNumber(body)) throw new Oops('Please remove the long ID or card number. We never need it.');
  const free = !soundsUrgent(body) && !await isMember(db, q.email);
  await db.tx(async t => {
    const r = await t.one(`UPDATE questions SET status='new', expert_id=NULL, bundle_id=NULL, follow_ups=follow_ups+1, urgent=urgent OR $4, due_at=now()+make_interval(hours=>$2), updated_at=now() WHERE id=$1 AND status IN('answered','solved') AND ($3::int IS NULL OR follow_ups<$3) RETURNING id`, [q.id, rules.hoursToAssign, free ? rules.followUpsFree : null, soundsUrgent(body)]);
    if (!r) throw new Oops('You have used the follow-up included with this question. Please see the other options on this page.', 409);
    await t.q(`INSERT INTO messages(question_id,side,kind,body) VALUES($1,'visitor','followup',$2)`, [q.id, body]);
    await log(t, q.id, null, 'reopened', `Back with the ${q.chapter} team`, true);
    await tellHeads(t, q.chapter_id, `${q.ref} needs more help`, 'The visitor replied to the answer. The full history is in the question.', q.ref);
  });
}

/** Gives an expert's open questions back to the heads when they lose a subject, or can no longer answer at all. */
export async function release(t: Q, userId: number, actor: number | null, why: string, subject = '') {
  const l = await t.q(`UPDATE questions q SET status=CASE WHEN status='waiting' THEN 'waiting' ELSE 'new' END, expert_id=NULL, bundle_id=NULL, due_at=now()+make_interval(hours=>$3), updated_at=now()
    WHERE expert_id=$1 AND status IN('assigned','waiting') AND NOT EXISTS(SELECT 1 FROM live_grants g WHERE g.user_id=$1 AND g.role='head' AND g.chapter_id=q.chapter_id)
    AND (NOT EXISTS(SELECT 1 FROM live_grants g WHERE g.user_id=$1 AND g.role='expert') OR ($2<>'' AND q.subject=$2)) RETURNING id, ref, chapter_id, status`, [userId, subject, rules.hoursToAssign]);
  for (const q of l) { await log(t, q.id, actor, 'returned_to_head', why); if (q.status === 'new') await tellHeads(t, q.chapter_id, `${q.ref} came back to you`, `${why}. Please choose another expert.`, q.ref) }
  return l.length;
}

/** Runs every minute. Ends approvals that ran out, and warns the office team about what needs a fresh check. */
export async function upkeep(db: Db) {
  const office = async (t: Q, subject: string, body: string, path: string) => { for (const u of await t.q(`SELECT DISTINCT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role IN('office','admin')`)) await sendEmail(t, u.email, subject, body, path, 'Open') };
  await db.q(`DELETE FROM signins WHERE at<now()-interval '180 days'`);
  await db.tx(async t => {
    for (const g of await t.q(`UPDATE grants g SET ended_at=now() FROM users u WHERE u.id=g.user_id AND g.ended_at IS NULL AND g.expires_at<now() RETURNING g.user_id, g.role, g.subject, u.name, u.email`)) {
      await t.q(`INSERT INTO audit(actor_id,action,target,reason) VALUES(NULL,'ended role',$1,'The approval ran out')`, [`${g.role} ${g.subject} for ${g.name}`]);
      if (g.role === 'expert') await release(t, g.user_id, null, 'The expert’s approval ran out', g.subject);
      if (g.email) await sendEmail(t, g.email, 'Your approval has ended', 'Your approval for this AIPC role has ended. The office team can renew it after a fresh check.');
      await office(t, `Approval ended: ${g.name}`, 'Check them again if they should continue.', g.role === 'expert' ? '/office/experts' : '/office/people');
    }
    for (const g of await t.q(`UPDATE grants g SET told_at=now() FROM users u WHERE u.id=g.user_id AND g.ended_at IS NULL AND g.told_at IS NULL AND g.expires_at<now()+interval '14 days' RETURNING u.name, g.role`)) await office(t, `Approval ends soon: ${g.name}`, 'Renew it within 14 days if they should continue.', g.role === 'expert' ? '/office/experts' : '/office/people');
    for (const g of await t.q(`UPDATE guides SET told_at=now() WHERE published AND told_at IS NULL AND review_due<now() RETURNING id, title`)) await office(t, `Please check a guide: ${g.title}`, 'It is hidden from search until someone checks it again.', '/office/guide/' + g.id);
  });
}

/** Runs every minute. Late questions first remind the head, then move up a level. Nothing waits silently. */
export async function escalate(db: Db) {
  const late = await db.q(`SELECT q.*, c.level, c.state cstate, c.district cdistrict, c.name chapter FROM questions q JOIN chapters c ON c.id=q.chapter_id WHERE q.status IN('new','assigned','review') AND q.due_at<now()`);
  let moved = 0;
  for (const q of late) await db.tx(async t => {
    const now = await t.one(`SELECT id FROM questions WHERE id=$1 AND due_at<now() AND status=$2 AND chapter_id=$3 FOR UPDATE`, [q.id, q.status, q.chapter_id]);
    if (!now) return;
    const last = await t.one(`SELECT 1 FROM events WHERE question_id=$1 AND type='reminded' AND created_at>$2::timestamptz AND chapter_id=$3 LIMIT 1`, [q.id, q.due_at, q.chapter_id]);
    const day = Date.now() - +new Date(q.due_at) > 24 * 36e5;
    if (!last) {
      await log(t, q.id, null, 'reminded', 'Reminder sent because this is late');
      await tellHeads(t, q.chapter_id, `${q.ref} is late`, 'Please act on it. If nobody does, it moves to the next team after one day.', q.ref);
      const e = q.expert_id && await t.one(`SELECT email FROM users WHERE id=$1`, [q.expert_id]);
      if (e && q.status === 'assigned') await sendEmail(t, e.email, `Your answer to ${q.ref} is late`, 'Please finish it or return it to the head.', '/team/answers/' + q.ref, 'Open the question');
    }
    if (!day || q.status !== 'new' || q.level === 'national') return;
    const up = await t.one(`SELECT * FROM chapters WHERE open AND ((level='district' AND state=$1 AND lower(district)=lower($3) AND $2='mandal') OR (level='state' AND state=$1 AND $2<>'state') OR level='national') AND EXISTS(SELECT 1 FROM live_grants g WHERE g.role='head' AND g.chapter_id=chapters.id AND g.ended_at IS NULL) ORDER BY array_position(ARRAY['district','state','national'],level) LIMIT 1`, [q.cstate, q.level, q.cdistrict]);
    if (!up) return;
    await t.q(`UPDATE questions SET chapter_id=$2, due_at=now()+make_interval(hours=>$3), updated_at=now() WHERE id=$1`, [q.id, up.id, rules.hoursToAssign]);
    await log(t, q.id, null, 'escalated', `Passed to the ${up.name} team so that it does not wait longer`, true);
    await tellHeads(t, up.id, `${q.ref} moved up to you`, `The ${q.chapter} team did not act in time.`, q.ref);
    moved++;
  });
  return { late: late.length, moved };
}

// ---------- Support team ----------
const steppingIn = (u: User, q: Row) => { if (!may(u, 'threads')) throw new Oops('Only the support team can do this.', 403); if (own(u, q)) throw new Oops('You cannot handle your own question.', 403) };
const openStatus = ['new', 'assigned', 'waiting', 'review'];

/** The person who asked wants help with the service itself, not with the subject. */
export async function askSupport(db: Db, q: Row, body: string) {
  if (body.length < 5) throw new Oops('Tell us what you need.');
  if (hasIdNumber(body)) throw new Oops('Please remove the long ID or card number. We never need it.');
  await db.tx(async t => {
    const before = await t.one(`SELECT help_at FROM questions WHERE id=$1 FOR UPDATE`, [q.id]);
    await t.q(`UPDATE questions SET help_at=coalesce(help_at,now()), urgent=urgent OR $2 WHERE id=$1`, [q.id, soundsUrgent(body)]);
    await t.q(`INSERT INTO messages(question_id,side,kind,body) VALUES($1,'visitor','help',$2)`, [q.id, body]);
    // One email for each request for help, not one for each line.
    if (!before?.help_at) for (const s of await t.q(`SELECT DISTINCT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='support'`)) await sendEmail(t, s.email, `${q.ref} asks the support team for help`, 'Open the thread to read it and reply.', '/admin/threads/' + q.ref, 'Open the thread');
  });
}
export async function supportWrite(db: Db, u: User, q: Row, body: string) {
  steppingIn(u, q);
  if (body.length < 5) throw new Oops('Write your message first.');
  await db.tx(async t => {
    await t.q(`INSERT INTO messages(question_id,side,kind,body) VALUES($1,'aipc','support',$2)`, [q.id, body]);
    await t.q(`UPDATE questions SET help_at=NULL WHERE id=$1`, [q.id]);
    await log(t, q.id, u.id, 'support_wrote', 'The support team wrote to the visitor');
    await sendEmail(t, q.email, `A message from the AIPC support team (${q.ref})`, `Hello ${q.name},\n\nOur support team wrote to you about your question.`, openLink(q.ref), 'Read the message');
  });
}
export async function supportNote(db: Db, u: User, q: Row, body: string) {
  steppingIn(u, q);
  if (body.length < 3) throw new Oops('Write the note first.');
  await log(db, q.id, u.id, 'note', body);
}
/** Reminds whoever holds the question now. Once an hour at most, so nobody is flooded. */
export async function nudge(db: Db, u: User, q: Row) {
  steppingIn(u, q);
  if (!['new', 'assigned', 'review'].includes(q.status)) throw new Oops('Nobody on the team needs to act on this one now.');
  await db.tx(async t => {
    await t.one(`SELECT id FROM questions WHERE id=$1 FOR UPDATE`, [q.id]);
    if (await t.one(`SELECT 1 FROM events WHERE question_id=$1 AND type='nudged' AND created_at>now()-interval '1 hour'`, [q.id])) throw new Oops('Someone sent a reminder less than an hour ago.', 409);
    const to = q.status === 'new' ? await t.q(`SELECT DISTINCT u.email, u.name FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='head' AND g.chapter_id=$1`, [q.chapter_id]) : q.status === 'assigned' ? await t.q(`SELECT email, name FROM users WHERE id=$1`, [q.expert_id]) : await t.q(`SELECT DISTINCT u.email, u.name FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='reviewer' AND u.id IS DISTINCT FROM $1::int AND u.email<>$2`, [q.expert_id, q.email]);
    if (!to.length) throw new Oops('Nobody holds this question now. Move it to another team.');
    const path = { new: '/team/inbox/', assigned: '/team/answers/', review: '/team/review/' }[q.status as 'new'] + q.ref;
    for (const x of to) await sendEmail(t, x.email, `Please look at ${q.ref}`, 'The support team asks you to act on this question today.', path, 'Open the question');
    await log(t, q.id, u.id, 'nudged', `Reminder sent to ${to.map(x => x.name).join(', ')}`);
  });
}
export async function closeForSupport(db: Db, u: User, q: Row, body: string) {
  steppingIn(u, q);
  if (body.length < 20) throw new Oops('Tell the person why we are closing this, and where they can go instead.');
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET status='closed', help_at=NULL, bundle_id=NULL, updated_at=now() WHERE id=$1 AND status=ANY($2::text[]) RETURNING id`, [q.id, openStatus])) throw gone();
    await t.q(`DELETE FROM answers WHERE question_id=$1 AND status<>'approved'`, [q.id]);
    await t.q(`INSERT INTO messages(question_id,side,kind,body) VALUES($1,'aipc','cannot',$2)`, [q.id, body]);
    await log(t, q.id, u.id, 'closed', 'The support team closed this question', true);
    await t.q(`INSERT INTO audit(actor_id,action,target,reason) VALUES($1,'closed question',$2,$3)`, [u.id, q.ref, body.slice(0, 300)]);
    await sendEmail(t, q.email, `About your question ${q.ref}`, `Hello ${q.name},\n\nWe have closed this question and written down why. You can write to us from the same page.`, openLink(q.ref), 'Read our message');
  });
}
export async function reopen(db: Db, u: User, q: Row, why: string) {
  steppingIn(u, q);
  if (!why) throw new Oops('Write why you are opening it again.');
  if (!q.email) throw new Oops('This person closed their account, so we cannot reply to them.');
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET status='new', expert_id=NULL, bundle_id=NULL, head_note=$2, due_at=now()+make_interval(hours=>$3), updated_at=now() WHERE id=$1 AND status='closed' RETURNING id`, [q.id, why, rules.hoursToAssign])) throw gone();
    await log(t, q.id, u.id, 'reopened_by_support', why);
    await log(t, q.id, u.id, 'reopened', `Open again with the ${q.chapter} team`, true);
    await t.q(`INSERT INTO audit(actor_id,action,target,reason) VALUES($1,'reopened question',$2,$3)`, [u.id, q.ref, why]);
    await tellHeads(t, q.chapter_id, `${q.ref} is open again`, `Reason: ${why}`, q.ref);
    await sendEmail(t, q.email, `Your question ${q.ref} is open again`, `Hello ${q.name},\n\nWe are looking at your question again.`, openLink(q.ref), 'See your question');
  });
}

/** Opening someone's private words needs a reason, covers one question, ends after an hour, and is checked by an admin afterwards. */
export const openedNow = (db: Q, u: User, q: Row) => db.one(`SELECT * FROM openings WHERE user_id=$1 AND question_id=$2 AND ends_at>now() ORDER BY id DESC LIMIT 1`, [u.id, q.id]);
export async function openThread(db: Db, u: User, q: Row, reason: string) {
  if (!may(u, 'open')) throw new Oops('Only the support team can do this.', 403);
  if (own(u, q)) throw new Oops('This is your own question. Read it in your account.', 403);
  if (reason.length < 10) throw new Oops('Write a clear reason. An admin checks it afterwards.');
  await db.tx(async t => {
    await t.q(`INSERT INTO openings(user_id,question_id,reason,ends_at) VALUES($1,$2,$3,now()+interval '1 hour')`, [u.id, q.id, reason]);
    await t.q(`INSERT INTO audit(actor_id,action,target,reason) VALUES($1,'opened private question',$2,$3)`, [u.id, q.ref, reason]);
  });
}

// ---------- Similar questions ----------
export async function bundle(db: Db, u: User, refs: string[], name: string, expertId: number) {
  const l = (await db.q(`SELECT q.*, c.name chapter, NULL expert FROM questions q JOIN chapters c ON c.id=q.chapter_id WHERE q.ref=ANY($1::text[]) ORDER BY q.id`, [refs]));
  if (l.length < 2) throw new Oops('Tick at least two questions.');
  if (l.some(q => !isHeadFor(u, q))) throw new Oops('One of these questions belongs to another team.', 403);
  if (l.some(q => q.status !== 'new' || q.bundle_id)) throw gone();
  if (new Set(l.map(q => q.subject)).size > 1 || new Set(l.map(q => q.language)).size > 1) throw new Oops('Group only questions with the same subject and the same language.');
  if (name.length < 5) throw new Oops('Give the group a short name, such as what they all ask.');
  if (l.some(q => q.email === u.email)) throw new Oops('You cannot handle your own question.', 403);
  const e = expertId === u.id ? u : (await experts(db, l[0].subject)).find(x => x.id === expertId && x.fits);
  if (!e) throw new Oops('Choose an expert who is approved for this subject.');
  if (l.some(q => q.email === e.email)) throw new Oops('A person cannot answer their own question.');
  if (e !== u && !e.available) throw new Oops(`${e.name} is not taking questions now. Choose someone else.`);
  if (e !== u && e.open + l.length > rules.mostOpen) throw new Oops(`${e.name} does not have room for ${l.length} more questions. Choose someone else.`);
  const b = (await db.one(`INSERT INTO bundles(name,subject,chapter_id,by_id) VALUES($1,$2,$3,$4) RETURNING id`, [name, l[0].subject, l[0].chapter_id, u.id]))!;
  for (const q of l) {
    await delegate(db, u, q, expertId, '', true);
    await db.tx(async t => { await t.q(`UPDATE questions SET bundle_id=$2 WHERE id=$1`, [q.id, b.id]); await log(t, q.id, u.id, 'grouped', `Grouped with ${l.length - 1} similar: ${name}`) });
  }
  await sendEmail(db, e.email, `${l.length} similar questions are yours to answer`, `They all ask: ${name}\n\nYou can write one shared answer and add what is different for each person.`, '/team/together/' + b.id, 'Write the answers');
  return b.id as number;
}
/** Takes one question out of its group. Its expert keeps it. */
export async function unbundle(db: Db, u: User, q: Row, why: string) {
  if (!isHeadFor(u, q) && q.expert_id !== u.id) throw new Oops('This question belongs to another team.', 403);
  if (!why) throw new Oops('Say why this question is different.');
  await db.tx(async t => {
    if (!await t.one(`UPDATE questions SET bundle_id=NULL WHERE id=$1 AND bundle_id IS NOT NULL RETURNING id`, [q.id])) throw gone();
    await log(t, q.id, u.id, 'ungrouped', `Taken out of the group: ${why}`);
  });
}
/** Adds one more question to a group that its expert is still working on. */
export async function addTo(db: Db, u: User, b: Row, q: Row, why: string) {
  if (!isHeadFor(u, q) || !headOf(u).includes(b.chapter_id)) throw new Oops('This question belongs to another team.', 403);
  if (!why) throw new Oops('Say why this question belongs in the group.');
  const first = await db.one(`SELECT expert_id, language FROM questions WHERE bundle_id=$1 AND status='assigned' ORDER BY id LIMIT 1`, [b.id]);
  if (!first) throw new Oops('This group is finished. Start a new one.');
  if (q.status !== 'new' || q.bundle_id) throw gone();
  if (q.subject !== b.subject || q.language !== first.language) throw new Oops('Group only questions with the same subject and the same language.');
  await delegate(db, u, q, first.expert_id, '');
  await db.tx(async t => { await t.q(`UPDATE questions SET bundle_id=$2 WHERE id=$1`, [q.id, b.id]); await log(t, q.id, u.id, 'grouped', `Added to the group ${b.name}: ${why}`) });
}
