/* Makes src/mapdata.json from Survey of India district borders (SOI_Districts.geojsonl, CC0, github.com/ramSeraph/indian_admin_boundaries).
   node scripts/map-data.mjs <file.geojsonl> */
import { createReadStream, writeFileSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';
import { feature, mergeArcs } from 'topojson-client';
import clip from 'polygon-clipping';

const states = [...readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8').match(/export const states = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const same = s => s.toUpperCase().replace(/&/g, 'AND').replace(/[^A-Z]/g, '').replace('ISLANDS', '');
const stateOf = s => states.find(n => same(n) === same(s)) ?? '';
const better = { 'Warangal (Urban)': 'Hanumakonda', 'Warangal (Rural)': 'Warangal', 'Ranjanna Sircilla': 'Rajanna Sircilla', 'Y S R Kadapa': 'YSR Kadapa', 'Narshimapura': 'Narsinghpur', 'Nivari': 'Niwari', 'Ahamadnagar': 'Ahmednagar', 'Sub Urban Mumbai': 'Mumbai Suburban', 'Gautambudhnagar': 'Gautam Buddha Nagar', 'Sas Nagar (Sahibzada Ajit Singh Nagar)': 'SAS Nagar (Mohali)', 'Trissur': 'Thrissur', 'Tuticorin': 'Thoothukudi', 'Janjgir - Champa': 'Janjgir-Champa', 'Haora': 'Howrah', 'Hugli': 'Hooghly' };
const nice = s => { const t = s.trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[\s(&-])([a-z])/g, (_, a, b) => a + b.toUpperCase()); return better[t] ?? t };

/* Lambert conic, as Indian national maps use */
const R = Math.PI / 180, p1 = 12.473 * R, p2 = 35.173 * R, tn = a => Math.tan(Math.PI / 4 + a / 2), n = Math.log(Math.cos(p1) / Math.cos(p2)) / Math.log(tn(p2) / tn(p1)), F = Math.cos(p1) * tn(p1) ** n / n, r0 = F / tn(24 * R) ** n;
const K = 2000, proj = ([x, y]) => { const r = F / tn(y * R) ** n, a = n * (x - 80) * R; return [r * Math.sin(a) * K, -(r0 - r * Math.cos(a)) * K] };

const f = [];
for await (const l of createInterface({ input: createReadStream(process.argv[2]) })) {
  const d = JSON.parse(l), p = d.properties, g = d.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const st = stateOf(p.STATE_C || p.STATE), dn = p.District_C || p.District;
  const neutral = !st || /^DISPUTED/.test(dn);
  f.push({ type: 'Feature', properties: { s: neutral ? '' : st, d: neutral ? '' : nice(dn) }, geometry: { type: 'MultiPolygon', coordinates: polys.map(q => q.map(r => r.map(proj))) } });
}
const topo = presimplify(topology({ d: { type: 'FeatureCollection', features: f } }, 2e5));
const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a / 2) };
let x0 = 1e9, y0 = 1e9;
for (const q of f) for (const p of q.geometry.coordinates) for (const [x, y] of p[0]) { if (x < x0) x0 = x; if (y < y0) y0 = y }
/* a space starts a new polygon; rings inside one polygon follow each other */
const shape = (coords, small, dp) => {
  const r = dp ? v => +v.toFixed(dp) : v => Math.round(v * 2) / 2, ps = coords.map(p => ({ p, a: area(p[0]) })).sort((a, b) => b.a - a.a).filter((q, i) => !i || q.a > small);
  const box = [1e9, 1e9, -1e9, -1e9];
  const d = ps.map(({ p }) => p.filter((q, i) => !i || area(q) > small).map(q => { const o = q.slice(0, -1).map(([x, y]) => { x = r(x - x0); y = r(y - y0); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); return x + ',' + y }).filter((v, i, a) => v !== a[i - 1]); return o.length > 2 ? 'M' + o.join(' ').replace(/ /g, 'L') + 'Z' : '' }).join('')).filter(Boolean).join(' ');
  return { d, box, at: middle(ps[0].p, r) };
};
/* the point furthest from the border: a good place for a name */
function middle(p, r) {
  const o = p[0], xs = o.map(q => q[0]), ys = o.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), e = Math.max(...ys); let best = [-1, 0, 0];
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
    const x = a + (b - a) * i / 24, y = c + (e - c) * j / 24; let inn = false, m = 1e9;
    for (const q of p) for (let k = 0, l = q.length - 1; k < q.length; l = k++) { const [ax, ay] = q[k], [bx, by] = q[l]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) inn = !inn; const L = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L)); m = Math.min(m, (x - ax - t * (bx - ax)) ** 2 + (y - ay - t * (by - ay)) ** 2) }
    if (inn && m > best[0]) best = [m, x, y];
  }
  return best[0] < 0 ? [r((a + b) / 2 - x0), r((c + e) / 2 - y0)] : [r(best[1] - x0), r(best[2] - y0)];
}
const G = topo.objects.d.geometries, keep = new Set(['Lakshadweep', 'Andaman and Nicobar Islands', 'Puducherry', 'Dadra and Nagar Haveli and Daman and Diu']);
const low = simplify(topo, 2.2), fine = { Lakshadweep: .001, 'Andaman and Nicobar Islands': .12, Puducherry: .02, 'Dadra and Nagar Haveli and Daman and Diu': .02 }, out = { states: {}, neutral: '' };
for (const s of states) {
  const g = G.filter(q => q.properties.s === s), k = keep.has(s), T = k ? simplify(topo, fine[s]) : low;
  const sum = c => c.reduce((a, p) => a + p.reduce((b, r, i) => b + (i ? -1 : 1) * area(r), 0), 0), parts = g.map(q => feature(T, q).geometry.coordinates), whole = parts.reduce((a, c) => a + sum(c), 0);
  let joined = feature(T, mergeArcs(T, g)).geometry.coordinates;
  if (Math.abs(sum(joined) / whole - 1) > .004) { const was = sum(joined) / whole; joined = clip.union(...parts); console.log('joined again:', s, was.toFixed(3), '->', (sum(joined) / whole).toFixed(3)) }
  const big = shape(joined, k ? .02 : 4, k ? 2 : 0);
  const size = Math.max(big.box[2] - big.box[0], big.box[3] - big.box[1]), eps = Math.max((size / 420) ** 2, k ? fine[s] : 0), hi = simplify(topo, eps);
  const ds = g.map(q => ({ n: q.properties.d, ...shape(feature(hi, q).geometry.coordinates, k ? 0 : eps * 5, 2) })).sort((a, b) => a.n.localeCompare(b.n));
  out.states[s] = { ...big, districts: ds };
}
out.neutral = shape(G.filter(q => !q.properties.s).flatMap(q => feature(low, q).geometry.coordinates), 0, 1).d;
const all = Object.values(out.states).map(s => s.box); out.size = [Math.ceil(Math.max(...all.map(b => b[2]))), Math.ceil(Math.max(...all.map(b => b[3])))];
writeFileSync(new URL('../src/mapdata.json', import.meta.url), JSON.stringify(out));
console.log(out.size, 'India', (Object.values(out.states).reduce((a, s) => a + s.d.length, 0) / 1024 | 0) + ' KB', 'neutral', out.neutral.length);
for (const [k, s] of Object.entries(out.states)) console.log(k, s.districts.length, (s.districts.reduce((a, q) => a + q.d.length, 0) / 1024 | 0) + ' KB', s.box.map(Math.round).join(' '), new Set(s.districts.map(q => q.n)).size === s.districts.length ? '' : 'DUPLICATE', s.districts.some(q => !q.d) ? 'EMPTY' : '');
