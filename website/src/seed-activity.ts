import type { Db, Q } from './db.ts';
import { rules } from './config.ts';

/** The same "random" numbers each time, so every copy of the demo shows the same picture. */
const dice = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 };
const HOUR = 36e5, DAY = 864e5;
/** One statement for many lines, because the database can be far away. */
const put = (t: Q, table: string, cols: Record<string, string>, l: Record<string, unknown>[], end = '') => l.length ? t.q(`INSERT INTO ${table}(${Object.keys(cols)}) SELECT ${Object.keys(cols)} FROM jsonb_to_recordset($1::jsonb) AS x(${Object.entries(cols).map(([k, v]) => `${k} ${v}`)}) ${end}`, [JSON.stringify(l)]) : Promise.resolve([]);

const first = ['Kavya', 'Suresh', 'Anil', 'Divya', 'Rohit', 'Lakshmi', 'Naveen', 'Swathi', 'Harish', 'Pooja', 'Manoj', 'Rekha', 'Vikram', 'Sneha', 'Ajay', 'Bhavana', 'Deepak', 'Geetha', 'Irfan', 'Jyothi', 'Kishore', 'Madhavi', 'Nikhil', 'Padma', 'Rakesh', 'Shalini', 'Tarun', 'Uma', 'Vinay', 'Yamini'];
const places: [string, string[], number][] = [['Telangana', ['Hyderabad', 'Warangal', 'Karimnagar', 'Nizamabad', 'Khammam'], 22], ['Karnataka', ['Bengaluru Urban', 'Mysuru'], 9], ['Tamil Nadu', ['Chennai', 'Coimbatore'], 8], ['Maharashtra', ['Pune', 'Nagpur'], 6], ['Delhi', ['New Delhi'], 5], ['Kerala', ['Ernakulam'], 2]];
const jobs = ['Lawyer', 'Accountant', 'Software professional', 'Business owner', 'Doctor or health worker', 'Teacher or researcher', 'Engineer'];
const asked: Record<string, string[]> = {
  business: ['Which licence does a home kitchen need?', 'How do I register a two-person firm?', 'Can I run a tuition centre from my flat?', 'What papers does a small loan need?', 'How do I close a shop registration?'],
  tax: ['Do I need GST for online sales?', 'I missed the last date for my return. What now?', 'How do I claim a tax refund?', 'Which bills should a freelancer keep?'],
  law: ['The builder is late with my flat. What can I do?', 'A shop will not replace a faulty phone.', 'How do I apply for legal aid in my district?', 'My tenant has stopped paying rent.', 'How do I change my name on old papers?'],
  work: ['My last salary was not paid.', 'Can my employer hold my certificates?', 'How much notice must I give?', 'How do I move my provident fund?'],
};

/**
 * A year of made-up activity, so that every page in the demo has something to show. Runs once.
 * Nobody here is a real person: the addresses end in demo.test, and the demo notice on every page says so.
 */
export async function activity(db: Db) {
  await db.tx(async t => {
    if (!await t.one(`INSERT INTO marks VALUES('activity-1') ON CONFLICT DO NOTHING RETURNING key`)) return;
    const who: Record<string, number> = Object.fromEntries((await t.q(`SELECT id,split_part(email,'@',1) k FROM users WHERE demo_note<>''`)).map(u => [u.k, u.id]));
    const ch: Record<string, number> = Object.fromEntries((await t.q(`SELECT id,slug FROM chapters`)).map(c => [c.slug, c.id]));
    if (['ravi', 'priya', 'sana', 'meera', 'arjun', 'farhan', 'latha', 'imran', 'kiran', 'dev', 'anita', 'nisha', 'asha'].some(k => !who[k]) || ['hyderabad', 'telangana', 'national'].some(k => !ch[k])) return;
    const r = dice(2027), now = Date.now(), iso = (n: number) => new Date(n).toISOString(), pick = <X>(l: readonly X[]) => l[Math.floor(r() * l.length)], between = (a: number, b: number) => a + r() * (b - a);
    // The team started before its first piece of work.
    await t.q(`UPDATE users SET created_at=now()-interval '390 days' WHERE demo_note<>'' AND email LIKE '%@demo.test'`);
    await t.q(`UPDATE grants SET granted_at=now()-interval '380 days' WHERE user_id IN(SELECT id FROM users WHERE demo_note<>'' AND email LIKE '%@demo.test') AND role<>'chairman'`);

    // ---------- Members: verified by one person, then paid ----------
    const spots = places.flatMap(([s, d, n]) => Array.from({ length: n }, (_, i) => [s, d[i % d.length]])), people = [...spots, ...Array.from({ length: 7 }, (_, i) => spots[i * 5])].map(([state, district], i) => {
      const paid = i < spots.length, job = jobs[i % jobs.length], join = paid ? now - Math.pow(r(), 1.5) * 345 * DAY - 2 * DAY : now - between(1, 6) * DAY;
      return { n: i, paid, email: `member${String(i + 1).padStart(2, '0')}@demo.test`, name: `${first[i % first.length]} ${'BCDGJKMNPRSTV'[(i * 5) % 13]}.`, state, district, profession: job, join, plan: ['once', 'once', 'yearly', 'half', 'quarter'][i % 5] };
    });
    await put(t, 'users', { email: 'text', name: 'text', state: 'text', district: 'text', profession: 'text', show_name: 'bool', created_at: 'timestamptz' }, people.map(p => ({ ...p, show_name: p.n % 6 !== 5, created_at: iso(p.join - 5 * DAY) })), 'ON CONFLICT(email) DO NOTHING');
    const ids: Record<string, number> = Object.fromEntries((await t.q(`SELECT id,email FROM users WHERE email LIKE 'member__@demo.test'`)).map(u => [u.email, u.id])), id = (p: { email: string }) => ids[p.email];
    await t.q(`UPDATE users SET languages='{English}' WHERE email LIKE 'member__@demo.test'`);
    const applied = { ref: 'text', user_id: 'int', profession: 'text', experience: 'text', proof: 'text', file_name: 'text', file_key: 'text', file_type: 'text', file_size: 'int', status: 'text', note: 'text', decided_by: 'int', decided_at: 'timestamptz', created_at: 'timestamptz' }, form = { experience: '6 to 10 years', proof: 'digilocker', file_name: 'DigiLocker test record', file_key: '', file_type: '', file_size: 0, note: '' };
    const ravi = await t.one(`SELECT m.*,u.profession FROM users u LEFT JOIN memberships m ON m.user_id=u.id WHERE u.id=$1`, [who.ravi]);
    await put(t, 'applications', applied, [...people.map((p, i) => {
      const sent = p.join - between(2, 5) * DAY, by = i % 5 < 3 ? who.latha : who.imran, state = p.paid ? 'approved' : ['sent', 'sent', 'sent', 'sent', 'more', 'rejected', 'rejected'][i - spots.length];
      return { ...form, ref: `APP-DEMO-9${String(i).padStart(3, '0')}`, user_id: id(p), profession: p.profession, status: state, created_at: iso(p.paid ? sent : p.join), note: state === 'more' ? 'Please add a clearer copy of the registration.' : state === 'rejected' ? 'The document does not show your name.' : '', decided_by: state === 'sent' ? null : by, decided_at: state === 'sent' ? null : iso(p.paid ? sent + between(6, 40) * HOUR : p.join + between(6, 20) * HOUR) };
    })], 'ON CONFLICT DO NOTHING');
    if (!await t.one(`SELECT 1 FROM applications WHERE user_id=$1`, [who.ravi])) await put(t, 'applications', applied, [{ ...form, ref: 'APP-DEMO-9100', user_id: who.ravi, profession: ravi!.profession || 'Business owner', status: 'approved', decided_by: who.latha, created_at: iso(now - 128 * DAY), decided_at: iso(now - 127 * DAY) }]);
    // Ravi is the example of a paid member, so his membership is always complete.
    await t.q(`INSERT INTO memberships(user_id,number,plan,starts_at,ends_at) VALUES($1,'DEMO-M-9100','once',now(),now()) ON CONFLICT(user_id) DO NOTHING`, [who.ravi]);
    const rm = (await t.one(`UPDATE memberships SET plan='once',starts_at=now()-interval '125 days',ends_at=now()-interval '125 days'+make_interval(years=>$2) WHERE user_id=$1 RETURNING id,term`, [who.ravi, rules.membershipYears]))!;
    await t.q(`DELETE FROM refunds WHERE payment_id IN(SELECT id FROM payments WHERE membership_id=$1)`, [rm.id]); await t.q(`DELETE FROM payments WHERE membership_id=$1`, [rm.id]);
    await t.q(`INSERT INTO payments(membership_id,term,part,amount,due_at,paid_at,receipt,bank_ref,matched_by,matched_at) VALUES($1,$2,1,$3,now()-interval '125 days',now()-interval '125 days','TEST-RAVI1000','SAMPLE-R1',$4,now()-interval '123 days')`, [rm.id, rm.term, rules.fee, who.anita]);

    await put(t, 'memberships', { user_id: 'int', number: 'text', plan: 'text', starts_at: 'timestamptz', ends_at: 'timestamptz' }, people.filter(p => p.paid).map(p => { const start = p.n === 7 ? now - 760 * DAY : p.n === 19 ? now - 695 * DAY : p.join, end = new Date(start); end.setFullYear(end.getFullYear() + rules.membershipYears); return { user_id: id(p), number: `DEMO-M-9${String(p.n).padStart(3, '0')}`, plan: p.plan, starts_at: iso(start), ends_at: end.toISOString() } }), 'ON CONFLICT(user_id) DO NOTHING');
    const ms = await t.q(`SELECT m.id,m.plan,m.starts_at,m.number FROM memberships m WHERE m.number LIKE 'DEMO-M-9%' AND m.user_id<>$1 ORDER BY m.number`, [who.ravi]), audits: Record<string, unknown>[] = [];
    const pays = ms.flatMap((m, k) => { const p = rules.plans[m.plan]; return Array.from({ length: p.parts }, (_, i) => {
      const due = new Date(m.starts_at); due.setMonth(due.getMonth() + i * p.months); const missed = i > 0 && k % 9 === 3 && +due < now, paid = +due < now && !missed ? +due + (i ? between(-3, 0) * DAY : 0) : 0, matched = paid && now - paid > 9 * DAY, receipt = paid ? `TEST-S${m.number.slice(-3)}${i + 1}` : null;
      if (matched) audits.push({ actor_id: who.anita, action: 'matched payment', target: receipt, reason: '', created_at: iso(Math.min(now, paid + between(1, 4) * DAY)) });
      return { membership_id: m.id, term: 1, part: i + 1, amount: p.amount, due_at: due.toISOString(), paid_at: paid ? iso(paid) : null, receipt, bank_ref: matched ? `SAMPLE-${m.number.slice(-3)}-${i + 1}` : '', matched_by: matched ? who.anita : null, matched_at: matched ? iso(Math.min(now, paid + 2 * DAY)) : null };
    }) });
    await put(t, 'payments', { membership_id: 'int', term: 'int', part: 'int', amount: 'int', due_at: 'timestamptz', paid_at: 'timestamptz', receipt: 'text', bank_ref: 'text', matched_by: 'int', matched_at: 'timestamptz' }, pays, 'ON CONFLICT DO NOTHING');
    await t.q(`INSERT INTO refunds(payment_id,reason,asked_by) SELECT id,'[Sample] Paid twice by mistake',$1 FROM payments WHERE bank_ref LIKE 'SAMPLE-0%' ORDER BY id LIMIT 1 ON CONFLICT DO NOTHING`, [who.anita]);

    // ---------- Questions: asked, passed on, answered, checked, and what the person said ----------
    const qs: any[] = [], total = 138, old = 111;
    for (let i = 0; i < total; i++) {
      const spot = i % 20 < 11 ? 'hyderabad' : i % 20 < 16 ? 'telangana' : 'national', subject = pick(['law', 'law', 'work', 'business', 'business', 'tax']), [state, district] = spot === 'hyderabad' ? ['Telangana', 'Hyderabad'] : spot === 'telangana' ? ['Telangana', pick(['Warangal', 'Karimnagar', 'Nizamabad', 'Khammam'])] : pick([['Karnataka', 'Mysuru'], ['Tamil Nadu', 'Chennai'], ['Maharashtra', 'Pune'], ['Delhi', 'New Delhi'], ['Kerala', 'Ernakulam']]);
      const live = i >= total - 9 ? ['new', 'new', 'assigned', 'assigned', 'assigned', 'assigned', 'waiting', 'review', 'review'][i - total + 9] : '', by = i % 4 === 0 ? pick(people.filter(p => p.paid)) : null;
      qs.push({ i, spot, subject, state, district, live, title: pick(asked[subject]), email: by?.email ?? `visitor${i}@demo.test`, name: by?.name ?? `Visitor ${i + 1}`, at: live ? now - between(8, 30) * HOUR : i < old ? now - 27 * DAY - (1 - Math.pow(i / old, 0.7)) * 330 * DAY - r() * 5 * DAY : now - (4 + (total - 10 - i) * 1.3) * DAY });
    }
    // Ravi's own three questions: solved, answered, and with an expert.
    [[20, 'business'], [104, 'tax'], [total - 6, 'law']].forEach(([i, subject], n) => Object.assign(qs[i], { email: 'ravi@demo.test', name: 'Ravi K.', spot: 'hyderabad', state: 'Telangana', district: 'Hyderabad', subject, title: ['Which licence does my shop sign need?', 'Do I need GST for online sales?', 'A supplier took my advance and stopped replying.'][n], ...(n < 2 ? { at: now - [96, 12][n] * DAY, end: ['solved', 'answered'][n] } : {}) }));
    const steps: Record<string, unknown>[] = [], words: any[] = [], answers: any[] = [];
    const rows = qs.map(q => {
      const ref = `DEMO-${9000 + q.i}`, head = q.spot === 'hyderabad' ? who.priya : who.sana, expert = ['business', 'tax'].includes(q.subject) ? who.meera : who.arjun, step = (type: string, at: number, actor: number | null, pub = false) => steps.push({ ref, type, actor_id: actor, created_at: iso(at), public: pub });
      let at = q.at, status = q.live; step('received', at, null, true); words.push({ ref, side: 'visitor', kind: 'question', body: `[Sample] ${q.title}`, created_at: iso(at) });
      const later = (a: number, b: number) => at = Math.min(now - 6e4, at + between(a, b) * (q.live ? 0.12 : 1) * HOUR);
      if (status !== 'new') {
        step('acknowledged', later(0.5, 6), head); step('delegated', later(0.5, r() < 0.12 ? 40 : 14), head);
        if (status === 'waiting') words.push({ ref, side: 'aipc', kind: 'clarify', body: '[Sample] Do you have a written agreement?', created_at: iso(later(2, 8)) });
        if (!['assigned', 'waiting'].includes(status)) {
          step('review', later(5, r() < 0.14 ? 70 : 42), expert);
          if (!q.live && r() < 0.13) { step('sent_back', later(2, 9), who.farhan); step('review', later(4, 20), expert) }
          answers.push({ ref, author_id: expert, body: '[Sample text for the demo. A qualified expert will write the real answer.]', sources: '[Official source to be added]', status: status === 'review' ? 'submitted' : 'approved', reviewer_id: status === 'review' ? null : who.farhan, created_at: iso(at) });
          if (status !== 'review') {
            step('approved', later(1, 14), who.farhan); words.push({ ref, side: 'aipc', kind: 'answer', body: '[Sample text for the demo. A qualified expert will write the real answer.]', created_at: iso(at) });
            status = q.end ?? (r() < 0.7 ? 'solved' : 'answered'); if (status === 'solved') step('solved', later(5, 70), null, true);
          }
        }
      }
      return { ref, name: q.name, email: q.email, phone: '9000000000', title: q.title, subject: q.subject, state: q.state, district: q.district, language: r() < 0.3 ? 'Telugu' : 'English', status, chapter_id: ch[q.spot], expert_id: status === 'new' ? null : expert, due_at: iso(q.live ? now + 21 * DAY : at + 2 * DAY), created_at: iso(q.at), updated_at: iso(at) };
    });
    await put(t, 'questions', { ref: 'text', name: 'text', email: 'text', phone: 'text', title: 'text', subject: 'text', state: 'text', district: 'text', language: 'text', status: 'text', chapter_id: 'int', expert_id: 'int', due_at: 'timestamptz', created_at: 'timestamptz', updated_at: 'timestamptz' }, rows, 'ON CONFLICT(ref) DO NOTHING');
    const qid: Record<string, number> = Object.fromEntries((await t.q(`SELECT id,ref FROM questions WHERE ref LIKE 'DEMO-9___'`)).map(x => [x.ref, x.id])), chapterOf = Object.fromEntries(rows.map(x => [x.ref, x.chapter_id])), tied = (l: any[]) => l.map(x => ({ ...x, question_id: qid[x.ref], chapter_id: chapterOf[x.ref] })).sort((a, b) => a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0);
    await put(t, 'events', { question_id: 'int', actor_id: 'int', type: 'text', public: 'bool', chapter_id: 'int', created_at: 'timestamptz' }, tied(steps));
    await put(t, 'messages', { question_id: 'int', side: 'text', kind: 'text', body: 'text', created_at: 'timestamptz' }, tied(words));
    await put(t, 'answers', { question_id: 'int', author_id: 'int', body: 'text', sources: 'text', status: 'text', reviewer_id: 'int', created_at: 'timestamptz' }, tied(answers));

    // ---------- Complaints and support tickets ----------
    const about = ['A late answer', 'Verification or membership', 'A wrong answer', 'My privacy', 'How someone treated me', 'Something else'], topic: [string, string][] = [['member', 'Renewal'], ['question', 'I cannot open my question'], ['idea', 'An idea for the website']];
    const wrong = about.map((a, i) => ({ ref: `C-DEMO-9${i}0`, name: `Visitor ${i + 1}`, email: `visitor${i}@demo.test`, about: a, body: '[Sample] This shows how a complaint looks.', status: i < 4 ? 'closed' : 'open', reply: i < 4 ? '[Sample] Thank you. We looked at it and wrote to you.' : '', handled_by: i < 4 ? who.kiran : null, at: now - [160, 92, 41, 12, 2, 1][i] * DAY }));
    await put(t, 'complaints', { ref: 'text', name: 'text', email: 'text', about: 'text', body: 'text', status: 'text', reply: 'text', handled_by: 'int', created_at: 'timestamptz' }, wrong.map(x => ({ ...x, created_at: iso(x.at) })), 'ON CONFLICT DO NOTHING');
    for (const x of wrong) if (x.handled_by) audits.push({ actor_id: who.kiran, action: 'answered complaint', target: x.ref, reason: '', created_at: iso(x.at + between(8, 46) * HOUR) });
    const help = Array.from({ length: 11 }, (_, i) => ({ ref: `T-DEMO-9${String(i).padStart(2, '0')}`, kind: topic[i % 3][0], topic: topic[i % 3][1], name: `Visitor ${i + 20}`, email: `visitor${i + 20}@demo.test`, body: '[Sample] This shows how a support ticket looks.', status: i < 8 ? 'closed' : 'open', reply: i < 8 ? '[Sample] This is fixed. Please try again.' : '', handled_by: i < 8 ? who.dev : null, at: now - (i < 8 ? 150 - i * 18 : 11 - i) * DAY }));
    await put(t, 'tickets', { ref: 'text', kind: 'text', topic: 'text', name: 'text', email: 'text', body: 'text', status: 'text', reply: 'text', handled_by: 'int', created_at: 'timestamptz', updated_at: 'timestamptz' }, help.map(x => ({ ...x, created_at: iso(x.at), updated_at: iso(x.at + (x.handled_by ? 9 * HOUR : 0)) })), 'ON CONFLICT DO NOTHING');
    for (const x of help) if (x.handled_by) audits.push({ actor_id: who.dev, action: 'answered ticket', target: x.ref, reason: '', created_at: iso(x.at + between(2, 20) * HOUR) });
    for (let i = 0; i < 14; i++) audits.push({ actor_id: who.kiran, action: pick(['published guide', 'approved guide', 'published event', 'changed page', 'accepted mentor']), target: '[Sample] Office work', reason: '', created_at: iso(now - r() * 80 * DAY) });
    for (let i = 0; i < 9; i++) audits.push({ actor_id: who.nisha, action: pick(['checked an opening', 'changed setting', 'approved guide', 'gave role']), target: '[Sample] Admin work', reason: '[Sample]', created_at: iso(now - r() * 80 * DAY) });
    await put(t, 'audit', { actor_id: 'int', action: 'text', target: 'text', reason: 'text', created_at: 'timestamptz' }, audits.sort((a: any, b: any) => a.created_at < b.created_at ? -1 : 1));

    // ---------- What members do ----------
    const paid = people.filter(p => p.paid), say = async (author: number, title: string, subject: string, body: string, at: number, parent: number | null = null) => (await t.one(`INSERT INTO talks(author_id,title,subject,body,parent_id,created_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`, [author, title, subject, body, parent, iso(at)]))!.id as number;
    const t1 = await say(who.ravi, '[Sample] How do you price your first job?', 'business', 'I charge by the hour, but new customers ask for one fixed price. How did you decide on yours?', now - 34 * DAY), t2 = await say(id(paid[4]), '[Sample] One page every new employee should read', 'work', 'We are writing one page about pay, leave and who to ask for help. What would you add?', now - 9 * DAY);
    for (const [k, on, body] of [[1, t1, 'I start with a small fixed job, and write down what it includes.'], [9, t1, 'Keep a note of your hours for the first five jobs. Then the fixed price is easy.'], [2, t2, 'Add how to read a salary slip.']] as const) await say(id(paid[k]), '', '', body, now - (on === t1 ? 30 - k : 7 - k) * DAY, on);
    await say(who.ravi, '', '', 'Add the notice period, and where to find it in the letter.', now - 6 * DAY, t2);
    const lessons = (await t.q(`SELECT id FROM lessons WHERE status='live' ORDER BY id`)).map(x => x.id as number);
    await put(t, 'learned', { user_id: 'int', lesson_id: 'int', done_at: 'timestamptz' }, [...lessons.slice(0, 3).map((l, i) => ({ user_id: who.ravi, lesson_id: l, done_at: iso(now - (70 - i * 20) * DAY) })), ...paid.flatMap(p => lessons.filter(() => r() < 0.3).map(l => ({ user_id: id(p), lesson_id: l, done_at: iso(now - r() * 60 * DAY) })))], 'ON CONFLICT DO NOTHING');
    const next = await t.one(`SELECT id FROM posts WHERE signup AND starts_at>now() ORDER BY id LIMIT 1`), before = await t.one(`SELECT id FROM posts WHERE title='[Sample] Know your rent agreement' LIMIT 1`);
    await put(t, 'signups', { post_id: 'int', user_id: 'int', status: 'text', came: 'bool', created_at: 'timestamptz' }, [...(next ? [who.ravi, ...paid.slice(0, 16).map(id)].map(u => ({ post_id: next.id, user_id: u, status: 'going', came: null, created_at: iso(now - r() * 9 * DAY) })) : []), ...(before ? [who.ravi, ...paid.slice(8, 30).map(id)].map((u, i) => ({ post_id: before.id, user_id: u, status: 'going', came: i % 4 !== 3, created_at: iso(now - 24 * DAY) })) : [])], 'ON CONFLICT DO NOTHING');
    if (await t.one(`SELECT 1 FROM mentors WHERE user_id=$1 AND status='approved'`, [who.sana]) && !await t.one(`SELECT 1 FROM pairs WHERE mentor_id=$1 AND learner_id=$2 AND status IN('asked','active')`, [who.sana, who.ravi])) {
      const p = await t.one(`INSERT INTO pairs(mentor_id,learner_id,goal,status,created_at) VALUES($1,$2,'[Sample] I want to hire and lead my first two people.','active',now()-interval '40 days') RETURNING id`, [who.sana, who.ravi]);
      await t.q(`INSERT INTO pair_notes(pair_id,user_id,body,created_at) VALUES($1,$2,'[Sample] Write down the three tasks only you can do. We start there.',now()-interval '38 days'),($1,$3,'[Sample] Done. The list was shorter than I thought.',now()-interval '30 days')`, [p!.id, who.sana, who.ravi]);
    }
    const offer = (u: number, kind: string, title: string, status: string, at: number, hours = 0) => t.q(`INSERT INTO offers(user_id,kind,title,subject,body,hours,status,by_id,created_at,decided_at) VALUES($1,$2,$3,'business','[Sample] This shows how an offer from a member looks.',$4,$5,$6,$7,$8)`, [u, kind, title, hours, status, status === 'sent' ? null : who.kiran, iso(at), status === 'sent' ? null : iso(at + DAY)]);
    await offer(who.ravi, 'time', '[Sample] Two hours a month for new shop owners', 'accepted', now - 50 * DAY, 2); await offer(who.ravi, 'guide', '[Sample] Keep a simple cash book', 'sent', now - 3 * DAY); await offer(id(paid[6]), 'activity', '[Sample] Help day at the town library', 'sent', now - 2 * DAY);
    await put(t, 'signins', { user_id: 'int', at: 'timestamptz' }, Object.entries(who).filter(([k]) => k !== 'chairman').flatMap(([, u]) => Array.from({ length: 8 + Math.floor(r() * 14) }, () => ({ user_id: u, at: iso(now - r() * 45 * DAY) }))));
  });
}
