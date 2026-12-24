import { asset } from './web.ts';
import { readFileSync } from 'node:fs';
import { h, raw, plural } from './html.ts';
import { states } from './config.ts';
import type { T } from './i18n.ts';

/* Shapes made by scripts/map-data.mjs from Survey of India borders. States and districts share one set of coordinates. */
type Shape = { d: string; box: number[]; at: number[] };
const data: { size: number[]; neutral: string; states: Record<string, Shape & { districts: (Shape & { n: string })[] }> } = JSON.parse(readFileSync(new URL('./mapdata.json', import.meta.url), 'utf8'));
if (states.some(s => !data.states[s]?.d)) throw new Error('The map and the list of states do not match.');

const names = Object.fromEntries(states.map(s => [s, data.states[s].districts.map(d => d.n)]));
export const districts = (state: string): string[] => names[state] ?? [];
type View = { states: Record<string, number>; local?: Record<string, number>; state?: string; district?: string };

/** India, or one state with its districts on top. Every shape is a real link; map3d.js raises the same shapes into 3D. */
export function indiaMap(t: T, v: View) {
  const s = v.state ? data.states[v.state] : null, [a, b, c, d] = s ? s.box : [0, 0, ...data.size], pad = Math.max(c - a, d - b, 4) * .06, low = Object.fromEntries(Object.entries(v.local ?? {}).map(([k, n]) => [k.toLowerCase(), n]));
  return h`<div class="m3" data-src="${asset('map3d.js')}" data-state="${v.state ?? ''}"><div class="m3b"><svg class="flat${s ? ' in' : ''}" viewBox="${[a - pad, b - pad, c - a + 2 * pad, d - b + 2 * pad].map(x => +x.toFixed(2)).join(' ')}" role="group" aria-label="${t(s ? 'Choose your district' : 'Choose your state')}"><g class="sts">${states.map(n => { const x = data.states[n], k = v.states[n]; return h`<a href="/chapters?state=${encodeURIComponent(n)}" data-n="${n}" data-at="${x.at.join(' ')}"${k ? raw(' class="has"') : ''}${s ? raw(' tabindex="-1"') : ''} aria-label="${n}${k ? `, ${plural(k, 'local team')}` : ''}"><path fill-rule="evenodd" d="${x.d}"/></a>` })}</g><path class="nt" d="${data.neutral}"/>${s ? h`<g class="ds">${s.districts.map(x => { const k = low[x.n.toLowerCase()]; return h`<a href="/chapters?state=${encodeURIComponent(v.state!)}&amp;district=${encodeURIComponent(x.n)}" data-n="${x.n}" data-at="${x.at.join(' ')}"${k ? raw(' class="has"') : ''}${x.n === v.district ? raw(' aria-current="true"') : ''} aria-label="${x.n}${k ? `, ${plural(k, 'local team')}` : ''}"><path fill-rule="evenodd" d="${x.d}"/></a>` })}</g>` : ''}</svg></div>
<div class="mturn"><button type="button" data-turn="-1" aria-label="${t('Turn left')}"><svg viewBox="0 0 24 24" width="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5v5h5M4.6 10A8 8 0 1 1 5 15.500"/></svg></button><span>${t('Drag to turn the map.')}</span><button type="button" data-turn="1" aria-label="${t('Turn right')}"><svg viewBox="0 0 24 24" width="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5v5h-5M19.400 10A8 8 0 1 0 19 15.500"/></svg></button></div>
<p class="fine">${t('Borders come from Survey of India data and are drawn simply. New districts may be missing.')} <a href="https://github.com/ramSeraph/indian_admin_boundaries/releases/tag/districts" rel="noopener">${t('Map source')}</a></p></div>`;
}
export const mapKey = (t: T, state = '', stateTeam = false) => h`<ul class="mkey"><li><i class="has"></i>${t(state ? 'A chapter is open' : 'Local teams are open')}</li><li><i></i>${t(state && stateTeam ? 'The state team answers' : 'The national team answers')}</li></ul>`;
