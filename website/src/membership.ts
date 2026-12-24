import { rupees } from './html.ts';
import type { Db, Q, Row } from './db.ts';
import { randomBytes } from 'node:crypto';
import { config, rules } from './config.ts';
import { dropFile, putFile } from './files.ts';
import { checkFile } from './scan.ts';
import { sendEmail } from './email.ts';
import { has, type User } from './auth.ts';
import { agree, Oops } from './questions.ts';

/** Looks at the file itself, not the name or type the browser claims. */
function kind(b: Buffer) {
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]))) return 'image/png';
  return null;
}
export const proofs: Record<string, [string, string]> = {
  registration: ['Professional registration', 'For example, a bar council or medical council number.'],
  degree: ['Degree or certificate', 'From a college, training centre or trade body.'],
  work: ['Proof of work', 'A work letter, business registration or examples of your work.'],
  ...(config.demo ? { digilocker: ['DigiLocker (test)', 'Shows how DigiLocker would work. No file is needed, and nothing leaves this website.'] } : {}),
};

/** True when this person refused the applicant earlier, so they may not decide again. */
export const refusedBefore = (db: Q, a: Row, who: number) => db.one(`SELECT 1 FROM applications WHERE user_id=$1 AND id<$2 AND status='rejected' AND decided_by=$3`, [a.user_id, a.id, who]);
export const application = (db: Q, userId: number) => db.one(`SELECT * FROM applications WHERE user_id=$1 ORDER BY id DESC LIMIT 1`, [userId]);
export async function apply(db: Db, u: User, a: { profession: string; experience: string; proof: string; fileName: string; file: Buffer; appeal?: string }) {
  // The DigiLocker test sends no file. It shows how that choice would work, and a person still decides.
  const test = config.demo && a.proof === 'digilocker', type = test ? '' : kind(a.file);
  if (type === null) throw new Oops('Add a PDF, JPG or PNG file.');
  if (a.file.length > rules.uploadBytes) throw new Oops('The file is larger than 10 MB.');
  // Before the database work starts, because a scan can take a few seconds.
  const { file, scanned } = type ? await checkFile(a.file, type) : { file: a.file, scanned: false };
  await db.tx(async t => {
      let old = '';
      const cur = await t.one(`SELECT * FROM applications WHERE user_id=$1 AND status IN('sent','more','approved') FOR UPDATE`, [u.id]);
      if (cur && cur.status !== 'more') throw new Oops('We already have your application.', 409);
      const key = type ? await putFile(t, 'proof', type, file) : '', name = test ? 'DigiLocker test record' : a.fileName.replace(/[^\w. -]/g, '_').slice(-100) || 'document';
      if (cur) {
        old = cur.file_key;
        await t.q(`UPDATE applications SET profession=$2,experience=$3,proof=$4,file_name=$5,file_key=$6,file_type=$7,file_size=$8,status='sent',created_at=now() WHERE id=$1`, [cur.id, a.profession, a.experience, a.proof, name, key, type, file.length]);
      } else {
        // After a refusal, the next person must be someone else.
        const before = await t.one(`SELECT id FROM applications WHERE user_id=$1 AND status='rejected' ORDER BY id DESC LIMIT 1`, [u.id]);
        const ref = (config.demo ? 'APP-DEMO-' : 'APP-') + String((await t.one(`SELECT nextval('ref_seq') n`))!.n).padStart(4, '0');
        await t.q(`INSERT INTO applications(appeal_of,appeal,ref,user_id,profession,experience,proof,file_name,file_key,file_type,file_size) VALUES($10,$11,$1,$2,$3,$4,$5,$6,$7,$8,$9)`, [ref, u.id, a.profession, a.experience, a.proof, name, key, type, file.length, before?.id ?? null, before ? a.appeal ?? '' : '']);
      }
      await t.q(`UPDATE applications SET scanned=$2 WHERE user_id=$1 AND status='sent'`, [u.id, scanned]);
      await t.q(`UPDATE users SET profession=$2 WHERE id=$1`, [u.id, a.profession]);
      await sendEmail(t, u.email, 'We received your application', `Hello ${u.name},\n\nA person on our verification team will check your document. You pay nothing before you are approved.`, '/account/verification', 'See your application');
      for (const v of await t.q(`SELECT u.email FROM live_grants g JOIN users u ON u.id=g.user_id WHERE g.role='verifier' AND g.ended_at IS NULL AND u.id<>$1`, [u.id])) await sendEmail(t, v.email, 'A new application to check', 'Oldest applications come first.', '/team/verify', 'Open the desk');
      if (old) await dropFile(t, old);
      await agree(t, u.email, 'Checking my profession', 'AIPC may use this document to check my profession, and what I have told you is true.', a.profession);
  });
}

export async function decide(db: Db, u: User, id: number, decision: string, note: string, ticked: number) {
  if (!has(u, 'verifier')) throw new Oops('Only the verification team can do this.', 403);
  const status = ({ approve: 'approved', more: 'more', reject: 'rejected' } as Record<string, string>)[decision];
  if (!status) throw new Oops('Choose a decision.');
  if (status !== 'approved' && note.length < 5) throw new Oops('Write a clear reason. The applicant will read it.');
  if (status === 'approved' && ticked < 4) throw new Oops('Finish all four checks before you approve.');
  const a = await db.one(`SELECT a.*, u.email, u.name FROM applications a JOIN users u ON u.id=a.user_id WHERE a.id=$1`, [id]);
  if (!a) throw new Oops('Application not found.', 404);
  if (a.user_id === u.id) throw new Oops('You cannot check your own application.', 403);
  if (await refusedBefore(db, a, u.id)) throw new Oops('You decided this person’s last application. A colleague must check this one.', 403);
  await db.tx(async t => {
    if (!await t.one(`UPDATE applications SET status=$2,note=$3,decided_by=$4,decided_at=now() WHERE id=$1 AND status='sent' RETURNING id`, [id, status, note, u.id])) throw new Oops('Someone has already decided this application.', 409);
    await t.q(`INSERT INTO audit(actor_id,action,target,reason) VALUES($1,$2,$3,$4)`, [u.id, 'application ' + status, a.ref, note]);
    const [s, b] = status === 'approved' ? ['Your application is approved', 'You can now choose how to pay for your membership.'] : status === 'more' ? ['We need one more document', `The team wrote: ${note}`] : ['We could not approve your application', `The reason: ${note}\n\nYou can apply again or appeal, and a different person will check it.`];
    await sendEmail(t, a.email, s, `Hello ${a.name},\n\n${b}${status === 'approved' && note ? `\n\nThe team wrote: ${note}` : ''}`, status === 'approved' ? '/account/membership' : '/account/verification', 'Open');
    // The decision is kept. The document is not needed after a final decision.
    if (status !== 'more') await dropFile(t, a.file_key);
  });
}

export async function membership(db: Q, userId: number): Promise<Row | null> {
  const m = await db.one(`SELECT * FROM memberships WHERE user_id=$1`, [userId]);
  if (!m) return null;
  m.history = await db.q(`SELECT * FROM payments WHERE membership_id=$1 ORDER BY term DESC, part`, [m.id]);
  m.payments = m.history.filter((p: Row) => p.term === m.term);
  const next = m.payments.find((p: Row) => !p.paid_at);
  m.next = next;
  m.status = new Date(m.ends_at) < new Date() ? 'ended' : next && new Date(next.due_at) < new Date() ? 'payment due' : 'active';
  // Renewal opens 60 days before the end, once the current term is fully paid.
  m.canRenew = !next && +new Date(m.ends_at) < Date.now() + 60 * 864e5;
  return m;
}

/** Test payments only. Each part can be paid once, even if the button is pressed twice. */
export async function pay(db: Db, u: User, plan: string, outcome: string, part: number, terms = false) {
  if (!config.demo) throw new Oops('Payments are not open yet. We will email you when they are. Your approval is safe.', 403);
  if (outcome !== 'works') throw new Oops('The test payment failed. No money was taken and your approval is safe. You can try again.', 402);
  await db.tx(async t => {
    const app = await t.one(`SELECT id FROM applications WHERE user_id=$1 AND status='approved' FOR UPDATE`, [u.id]);
    if (!app) throw new Oops('You can pay after we approve your application.', 403);
    const p = rules.plans[plan], due = async (m: Row, from: Date) => {
      if (!terms) throw new Oops('Please read the membership terms and tick the box.');
      await agree(t, u.email, 'Membership terms', `I have read the membership terms. ${rupees(p.amount * p.parts)} for ${rules.membershipYears} years, ${p.label.toLowerCase()}.`, m.number);
      for (let i = 1; i <= p.parts; i++) await t.q(`INSERT INTO payments(membership_id,term,part,amount,due_at) VALUES($1,$2,$3,$4,$5::timestamptz+make_interval(months=>$6))`, [m.id, m.term, i, p.amount, from.toISOString(), (i - 1) * p.months]) };
    let m = await t.one(`SELECT * FROM memberships WHERE user_id=$1`, [u.id]);
    if (!m) {
      if (!p || part !== 1) throw new Oops('Choose how you would like to pay.');
      const no = (config.demo ? 'DEMO-M-' : 'M-') + String((await t.one(`SELECT nextval('ref_seq') n`))!.n).padStart(4, '0');
      m = (await t.one(`INSERT INTO memberships(user_id,number,plan,starts_at,ends_at) VALUES($1,$2,$3,now(),now()+make_interval(years=>$4)) RETURNING *`, [u.id, no, plan, rules.membershipYears]))!;
      await due(m, new Date());
    } else if (part === 1 && (await membership(t, u.id))!.canRenew) {
      if (!p) throw new Oops('Choose how you would like to pay.');
      const from = new Date(Math.max(Date.now(), +new Date(m.ends_at)));
      m = (await t.one(`UPDATE memberships SET term=term+1, plan=$2, starts_at=CASE WHEN ends_at<now() THEN now() ELSE starts_at END, ends_at=$3::timestamptz+make_interval(years=>$4) WHERE id=$1 RETURNING *`, [m.id, plan, from.toISOString(), rules.membershipYears]))!;
      await due(m, from);
    }
    const next = await t.one(`SELECT * FROM payments WHERE membership_id=$1 AND term=$2 AND paid_at IS NULL ORDER BY part LIMIT 1`, [m.id, m.term]);
    if (!next || next.part !== part) throw new Oops('This part is already paid.', 409);
    const receipt = 'TEST-' + randomBytes(4).toString('hex').toUpperCase();
    await t.q(`UPDATE payments SET paid_at=now(), receipt=$2 WHERE id=$1`, [next.id, receipt]);
    await sendEmail(t, u.email, part === 1 ? 'Your membership is active' : 'We received your payment', `Hello ${u.name},\n\nTest payment of ₹${next.amount} received. Receipt ${receipt}. No real money was taken.\n\nYour member number is ${m.number}.`, '/account/membership', 'See your membership');
  });
}
