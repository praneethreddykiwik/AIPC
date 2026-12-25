import type { Db, Q, Row } from './db.ts';
import { rules } from './config.ts';

/** What an admin may change without a developer: name, wording, and the lowest and highest value allowed. */
export const editable = {
  hoursToAssign: ['Hours for a head to pass a question on', 1, 168],
  hoursToAnswer: ['Hours for an expert to answer', 1, 336],
  mostOpen: ['Most open questions for one expert', 1, 100],
  sessionDays: ['Days before a person must sign in again', 1, 60],
  fee: ['Membership fee for two years, in rupees', 8, 100_000],
  questionsFree: ['Questions a non-member can send in 30 days. 0 means no limit', 0, 100],
  budget: ['Monthly limit for running costs, in rupees. 0 means no limit', 0, 10_000_000],
} as const satisfies Record<string, readonly [string, number, number]>;
export type Setting = keyof typeof editable;

/** Every way to pay adds up to the same fee. */
export function setFee(fee: number) { rules.fee = fee; for (const p of Object.values(rules.plans)) p.amount = fee / p.parts }
export function apply(l: Row[]) {
  for (const { key, value } of l) {
    if (!(key in editable)) continue;
    if (key === 'fee') setFee(value); else (rules as any)[key] = value;
  }
}
/** Read at the start and every minute, so several servers agree. */
export const loadSettings = async (db: Q) => apply(await db.q(`SELECT key, value FROM settings`));

export type Pause = Row;
export const pauses = (db: Q) => db.q(`SELECT p.*, u.name FROM pauses p LEFT JOIN users u ON u.id=p.by_id WHERE ended_at IS NULL ORDER BY p.id`);
/** The pause that covers this place and subject, if there is one. */
export const pausedFor = (db: Q, state: string, subject: string) => db.one(`SELECT * FROM pauses WHERE ended_at IS NULL AND (state='' OR state=$1) AND (subject='' OR subject=$2) ORDER BY id LIMIT 1`, [state, subject]);
