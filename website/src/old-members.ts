import type { Db, Q, Row } from './db.ts';
import type { User } from './auth.ts';
import { professions, states } from './config.ts';
import { agree, Oops } from './questions.ts';
import { isEmail } from './web.ts';

/** The list AIPC had before this website. Nobody gets an account from it. A person signs in with the same email and says yes. */
export const columns = ['name', 'email', 'phone', 'state', 'district', 'profession', 'member_number', 'joined_on', 'valid_until'];
export const template = columns.join(',') + '\r\n"[Sample] Name",name@example.com,9000000000,Telangana,Hyderabad,Lawyer,OLD-001,2025-04-01,2027-03-31\r\n';
export const mostRows = 5000;

/** Reads a CSV file, with quotes, commas inside quotes and either kind of line end. */
export function csv(text: string) {
  const out: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const x = text[i];
    if (quoted) { if (x !== '"') cell += x; else if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false }
    else if (x === '"' && !cell) quoted = true;
    else if (x === ',') { row.push(cell); cell = '' }
    else if (x === '\n' || x === '\r') { if (x === '\r' && text[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = '' }
    else cell += x;
  }
  if (quoted) throw new Oops('A quotation mark in this file is never closed. Save it again as CSV and retry.');
  if (cell || row.length) { row.push(cell); out.push(row) }
  return out.filter(r => r.some(x => x.trim()));
}
/** 2027-03-31, or the Indian order: 31/03/2027. */
export function date(s: string) {
  const a = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), b = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/), [y, m, d] = a ? [a[1], a[2], a[3]] : b ? [b[3], b[2], b[1]] : ['', '', ''];
  const t = new Date(Date.UTC(+y, +m - 1, +d));
  return y && +y > 1900 && t.getUTCMonth() === +m - 1 && t.getUTCDate() === +d ? t.toISOString().slice(0, 10) : '';
}

export type Line = { line: number; why: string };
export async function read(db: Q, file: Buffer) {
  let text: string; try { text = new TextDecoder('utf-8', { fatal: true }).decode(file) } catch { throw new Oops('Save the list as “CSV UTF-8” and try again.') }
  const [head, ...rows] = csv(text), at = Object.fromEntries((head ?? []).map((x, i) => [x.trim().toLowerCase().replace(/[\s-]+/g, '_'), i]));
  const missing = ['name', 'email', 'member_number', 'valid_until'].filter(x => !(x in at));
  if (missing.length) throw new Oops(`The first line must name the columns. Missing: ${missing.join(', ')}.`);
  if (!rows.length) throw new Oops('The list is empty.');
  if (rows.length > mostRows) throw new Oops(`One file can hold ${mostRows} people. Split the list.`);
  const taken = await db.q(`SELECT lower(email) email, number FROM old_members UNION ALL SELECT lower(u.email), m.number FROM memberships m JOIN users u ON u.id=m.user_id`), mails = new Set(taken.map(x => x.email)), numbers = new Set(taken.map(x => x.number));
  const good: Row[] = [], bad: Line[] = [];
  rows.forEach((r, i) => {
    const v = (k: string, max = 120) => (r[at[k]] ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max), no = (why: string) => { bad.push({ line: i + 2, why }) };
    const email = v('email', 200).toLowerCase(), number = v('member_number', 40), ends = date(v('valid_until')), began = v('joined_on'), starts = began ? date(began) : ends;
    if (!v('name')) return no('The name is missing.');
    if (!isEmail(email)) return no('The email is missing or not complete.');
    if (!number) return no('The member number is missing.');
    if (!ends || !starts) return no('Write dates like 2027-03-31 or 31/03/2027.');
    if (starts > ends) return no('It ends before it starts.');
    if (mails.has(email)) return no('This email is already a member or on an earlier line.');
    if (numbers.has(number)) return no('This member number is already used.');
    mails.add(email); numbers.add(number);
    const same = (l: string[], x: string) => l.find(y => y.toLowerCase() === x.toLowerCase()) ?? '';
    good.push({ email, number, name: v('name', 100), phone: v('phone', 20), state: same(states, v('state')), district: v('district', 80), profession: same(professions, v('profession')), starts_on: starts, ends_on: ends });
  });
  return { good, bad };
}
/** Keeps the good lines aside. They count only after an admin has looked and pressed Add. */
export async function keep(db: Db, who: number, name: string, l: Awaited<ReturnType<typeof read>>) {
  return db.tx(async t => {
    const id = (await t.one(`INSERT INTO imports(name,by_id,bad) VALUES($1,$2,$3) RETURNING id`, [name, who, JSON.stringify(l.bad.slice(0, 200))]))!.id as number;
    await t.q(`INSERT INTO old_members(import_id,email,number,name,phone,state,district,profession,starts_on,ends_on) SELECT $1,email,number,name,phone,state,district,profession,starts_on,ends_on FROM jsonb_to_recordset($2::jsonb) x(email text,number text,name text,phone text,state text,district text,profession text,starts_on date,ends_on date)`, [id, JSON.stringify(l.good)]);
    return id;
  });
}
/** The old membership waiting for this person. Their email was proved when they signed in. */
export const waiting = (db: Q, u: User) => db.one(`SELECT o.*, o.ends_on::text ends FROM old_members o JOIN imports i ON i.id=o.import_id WHERE o.email=lower($1) AND o.claimed_at IS NULL AND i.added_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM memberships WHERE user_id=$2)`, [u.email, u.id]);
export async function claim(db: Db, u: User) {
  await db.tx(async t => {
    const o = await waiting(t, u); if (!o || !await t.one(`UPDATE old_members SET claimed_at=now() WHERE id=$1 AND claimed_at IS NULL RETURNING id`, [o.id])) throw new Oops('We have no old membership waiting for this email.', 409);
    // Valid until the end of the last day, in India.
    await t.q(`INSERT INTO memberships(user_id,number,plan,starts_at,ends_at) VALUES($1,$2,'old',$3::date::timestamp AT TIME ZONE 'Asia/Kolkata',($4::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata' - interval '1 second')`, [u.id, o.number, o.starts_on, o.ends_on]);
    await t.q(`UPDATE users SET name=CASE WHEN name='' THEN $2 ELSE name END, phone=CASE WHEN phone='' THEN $3 ELSE phone END, state=CASE WHEN state='' THEN $4 ELSE state END, district=CASE WHEN district='' THEN $5 ELSE district END, profession=CASE WHEN profession='' THEN $6 ELSE profession END WHERE id=$1`, [u.id, o.name, o.phone, o.state, o.district, o.profession]);
    await agree(t, u.email, 'Membership terms', 'This old membership is mine, and I have read the membership terms.', o.number);
    // The details now live in the account, so the copy goes.
    await t.q(`UPDATE old_members SET name='',phone='',state='',district='',profession='' WHERE id=$1`, [o.id]);
  });
}
