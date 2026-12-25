export class Raw { s: string; constructor(s: string) { this.s = s } toString() { return this.s } }
export const esc = (v: unknown) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const put = (v: unknown): string => v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(put).join('') : v instanceof Raw ? v.s : esc(v);
/** Every value put into a page is escaped unless it is itself made by h``. */
export const h = (s: TemplateStringsArray, ...v: unknown[]) => new Raw(s.reduce((a, p, i) => a + put(v[i - 1]) + p));
export const raw = (s: string) => new Raw(s);

/** Plain text to safe paragraphs and lists. Lines starting with "- " or "1. " become lists, "## " a heading. */
export function prose(text: string, links = false) {
  // Only pages written by the office team may hold links.
  const line = (l: string) => links ? raw(esc(l).replace(/\[([^\]]+)\]\((\/[\w\-./?=]*|https:\/\/[^\s()&]+)\)/g, '<a href="$2">$1</a>')) : l;
  const out: Raw[] = [];
  const kind = (l: string) => /^- /.test(l) ? 'ul' : /^\d+\. /.test(l) ? 'ol' : /^## /.test(l) ? 'h2' : 'p';
  for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n').filter(l => l.trim());
    // Lines of the same kind belong together, so a list may follow its opening line directly.
    for (let i = 0; i < lines.length;) {
      const k = kind(lines[i]), run: string[] = [];
      do run.push(lines[i++]); while (i < lines.length && k !== 'h2' && kind(lines[i]) === k);
      if (k === 'p') out.push(h`<p>${run.map((l, n) => h`${n ? raw('<br>') : ''}${line(l)}`)}</p>`);
      else if (k === 'h2') out.push(h`<h2>${run[0].slice(3)}</h2>`);
      else { const li = run.map(l => h`<li>${line(l.replace(/^(- |\d+\. )/, ''))}</li>`); out.push(k === 'ul' ? h`<ul>${li}</ul>` : h`<ol>${li}</ol>`) }
    }
  }
  return h`${out}`;
}
export function sources(text: string) {
  const l = text.split('\n').map(x => x.trim()).filter(Boolean);
  if (!l.length) return '';
  return h`<ul class="src">${l.map(x => { const m = x.match(/^(.*?)\s*(https:\/\/[^\s<>"']+)$/); return m ? h`<li><a href="${m[2]}" rel="noopener noreferrer" target="_blank">${m[1] || m[2]}</a></li>` : h`<li>${x}</li>` })}</ul>`;
}
const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...o }); return (d: Date | string) => f.format(new Date(d)) };
export const day = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
export const when = fmt({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'page';
/** An event saved at midnight has no known time, so only its day is shown. */
export const eventWhen = (d: Date | string) => new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' }) === '00:00:00' ? day(d as any) : when(d as any);
