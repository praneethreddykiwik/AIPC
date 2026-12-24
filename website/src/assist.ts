import type { Q, Row } from './db.ts';
import { wordsOf } from './site.ts';

/**
 * Help for the people who help. Everything here runs on this server: nothing is sent to an outside AI service.
 * A person always decides. To use an AI service later, replace these three functions and keep their shape.
 */

const hide: [RegExp, string][] = [
  [/[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/gi, '[email hidden]'],
  [/(?<!\d)(?:\+?91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?!\d)/g, '[phone hidden]'],
  [/(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}(?:[ -]?\d{4})?(?!\d)/g, '[number hidden]'],
  [/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[PAN hidden]'],
  [/(?<!\d)\d{9,18}(?!\d)/g, '[number hidden]'],
  // Only words with a capital letter count as a name, so the sentence after it stays.
  [/\b((?:[Mm]y|[Hh]is|[Hh]er|[Tt]heir) name is|[Ii] am called|[Tt]his is) (?!(?:Not|A|An|The|My|About|Very|For|I)\b)\p{Lu}[\p{L}.]*(?: \p{Lu}[\p{L}.]*){0,2}/gu, '$1 [name hidden]'],
];
/** Takes out private details. `known` are names we already hold, such as the visitor's. A person must still read the text before it is shared. */
export function redact(text: string, known: string[] = []) {
  for (const [r, to] of hide) text = text.replace(r, to);
  for (const n of known.flatMap(k => [k, ...k.split(/\s+/)]).filter(k => k.length > 3)) text = text.replace(new RegExp(`(?<![\\p{L}\\p{M}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}])`, 'giu'), '[name hidden]');
  return text;
}

const root = (w: string) => w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w;
/** Groups texts that ask nearly the same thing. Rare words count for more than common ones. */
export function alike<R extends { id: number; text: string }>(l: R[], least = 0.3): R[][] {
  const words = l.map(x => new Set((x.text.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []).filter(w => wordsOf(w).length).map(root))), seen = new Map<string, number>();
  for (const s of words) for (const w of s) seen.set(w, (seen.get(w) ?? 0) + 1);
  const weight = (w: string) => Math.log(1 + (l.length + 1) / seen.get(w)!), size = words.map(s => Math.sqrt([...s].reduce((n, w) => n + weight(w) ** 2, 0)));
  const close = (a: number, b: number) => size[a] && size[b] ? [...words[a]].reduce((n, w) => n + (words[b].has(w) ? weight(w) ** 2 : 0), 0) / (size[a] * size[b]) : 0;
  // Each group is built around its first question, so a chain of half-alike questions never becomes one big group.
  const used = new Set<number>(), out: R[][] = [];
  for (let a = 0; a < l.length; a++) {
    if (used.has(a)) continue;
    const g = [a]; for (let b = a + 1; b < l.length; b++) if (!used.has(b) && close(a, b) >= least) g.push(b);
    if (g.length > 1) { g.forEach(i => used.add(i)); out.push(g.map(i => l[i])) }
  }
  return out;
}

export const draftMark = '[Starting point';
/** A first draft made only from our own checked guides. The expert must change it, and it cannot be sent while the first line is still there. */
export async function startingPoint(db: Q, text: string, search: (db: Q, text: string, subject: string, limit: number) => Promise<Row[]>, subject: string) {
  const g = (await search(db, text, subject, 1))[0] ?? (await search(db, text, '', 1))[0];
  if (!g) return null;
  const full = await db.one(`SELECT title, body, sources FROM guides WHERE id=$1`, [g.id]);
  return { title: full!.title as string, body: `${draftMark}, from our guide “${full!.title}”. Make it fit this person, then delete this line.]\n\n${full!.body}`, sources: full!.sources as string };
}
