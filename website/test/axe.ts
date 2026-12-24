import { Person } from './help.ts';

/** Automatic accessibility checks. Colours need a real browser, so they are checked there. */
export async function check(l: [Person, string][]) {
  const { JSDOM, VirtualConsole } = await import('jsdom'), axe = (await import('axe-core')).default, bad: string[] = [];
  for (const [p, u] of l) {
    const r = await p.get(u); if (r.statusCode !== 200) { bad.push(`${u}: ${r.statusCode}`); continue }
    const w = new JSDOM(r.body, { runScripts: 'outside-only', virtualConsole: new VirtualConsole() }).window as any; w.eval(axe.source);
    for (const v of (await w.axe.run(w.document, { rules: { 'color-contrast': { enabled: false } } })).violations) bad.push(`${u}: ${v.id}: ${v.nodes.slice(0, 2).map((n: any) => n.html.slice(0, 140)).join(' | ')}`);
    w.close();
  }
  return bad;
}
