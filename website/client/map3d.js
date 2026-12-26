/* Raises the flat map on the page into 3D. The links in the page stay the single source: shapes, names, colours and where each one leads. */
import { WebGLRenderer, Scene, PerspectiveCamera, AmbientLight, DirectionalLight, Mesh, MeshLambertMaterial, ShadowMaterial, PlaneGeometry, ExtrudeGeometry, SphereGeometry, CylinderGeometry, Shape, Path, Vector2, Vector3, Color, Raycaster, Group } from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

const box = document.querySelector('.m3'), stage = box.querySelector('.m3b'), still = matchMedia('(prefers-reduced-motion:reduce)').matches, live = !!document.getElementById('map-head');
const CX = 448, CY = 515, FOV = 26, TILT = .72;
const C = { plain: ['#ffffff', '#9c8a62'], has: ['#C8923F', '#8a5c1c'], on: ['#5E8F6B', '#17382b'], over: ['#A9CBEA', '#3F6F9F'], overHas: ['#5B93CC', '#1F4A75'], far: ['#efeadb', '#cfc6ac'], nt: ['#d5d1c2', '#b7b19c'] };
const col = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, v.map(c => new Color(c))]));

let gl;
try { gl = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }) } catch { gl = null }
if (gl) start();

async function start() {
  gl.shadowMap.enabled = true; gl.setClearColor(0, 0);
  const cv = gl.domElement, lab = document.createElement('div'), tip = document.createElement('span');
  cv.setAttribute('aria-hidden', 'true'); lab.className = 'mlab'; lab.setAttribute('aria-hidden', 'true'); tip.className = 'tip'; lab.append(tip); stage.append(cv, lab);
  const scene = new Scene(), cam = new PerspectiveCamera(FOV, 1, 1, 6000), sun = new DirectionalLight('#fff', 2.1), ink = new LineMaterial({ color: '#17231c', linewidth: 1.5 }), pale = new LineMaterial({ color: '#8fa9c8', linewidth: 1 });
  scene.add(new AmbientLight('#fff', 1.55), sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); gl.shadowMap.autoUpdate = false; sun.shadow.bias = -.0006; sun.shadow.normalBias = .3;
  const floor = new Mesh(new PlaneGeometry(6000, 6000), new ShadowMaterial({ color: '#17231c', opacity: .2 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const nation = new Group(), local = new Group(); scene.add(nation, local);
  let areas = [], home = [], over = null, focus = null, view = null, busy = false, W = 1, H = 1;
  const at = { x: 0, z: 0, d: 2400, a: 0 }, to = { x: 0, z: 0, d: 2400, a: 0 };

  /* a space in the path starts a new polygon; rings inside one polygon follow each other */
  const read = d => d.split(' M').map(p => p.replace(/^M/, '').split(/Z?M|Z/).filter(Boolean).map(r => { const n = r.match(/-?[\d.]+/g).map(Number), o = []; for (let i = 0; i < n.length; i += 2) o.push(new Vector2(n[i] - CX, CY - n[i + 1])); return o }).filter(r => r.length > 2)).filter(p => p.length);
  function area(a, unit, kind) {
    const polys = read(a.querySelector('path').getAttribute('d')), shapes = polys.map(p => { const s = new Shape(p[0]); s.holes = p.slice(1).map(q => new Path(q)); return s });
    const geo = new ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2);
    const mats = [0, 1].map(i => new MeshLambertMaterial({ color: col.plain[i], polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })), mesh = new Mesh(geo, mats);
    mesh.castShadow = mesh.receiveShadow = true;
    const seg = []; for (const p of polys) for (const r of p) r.forEach((q, i) => { const w = r[(i + 1) % r.length]; seg.push(q.x, 1.002, -q.y, w.x, 1.002, -w.y) });
    const line = new LineSegments2(new LineSegmentsGeometry().setPositions(seg), ink); mesh.add(line);
    const xs = polys[0][0].map(q => q.x), ys = polys[0][0].map(q => q.y), w = Math.max(...xs) - Math.min(...xs), g = Math.max(...ys) - Math.min(...ys), [px, py] = a.dataset.at.split(' ').map(Number);
    const o = { edge: polys.flatMap(p => p[0].filter((_, i) => i % 6 === 0).map(q => [q.x, -q.y])), low: /^(Andaman|Lakshadweep)/.test(a.dataset.n), a, kind, mesh, mats, line, name: a.dataset.n, x: px - CX, z: py - CY, w, g, h: .01, th: 1, c: [col.plain[0].clone(), col.plain[1].clone()], tc: col.plain, wait: 0, has: a.classList.contains('has'), pin: null, el: document.createElement('span') };
    o.el.textContent = o.name; lab.append(o.el); mesh.userData.o = o;
    /* places too small to tap get a pin */
    if (Math.max(w, g) < unit * (kind === 'district' ? .035 : .02)) { o.pin = new Group(); const s = unit * .009, m = [new Mesh(new SphereGeometry(s, 20, 14), mats[0]), new Mesh(new CylinderGeometry(s * .22, s * .22, s * 3, 8), mats[1])]; m[0].position.y = s * 3.4; m[1].position.y = s * 1.5; m.forEach(k => { k.castShadow = true; k.userData.o = o; o.pin.add(k) }); o.pin.position.set(o.x, 0, o.z); o.top = s * 4.6 }
    return o;
  }
  const drop = l => l.forEach(o => { o.mesh.geometry.dispose(); o.line.geometry.dispose(); o.mats.forEach(m => m.dispose()); o.el.remove(); o.pin?.children.forEach(k => k.geometry.dispose()) });
  const svg = () => stage.querySelector('svg.flat');
  function neutral() { const p = svg().querySelector('.nt'), w = document.createElement('a'); w.dataset.n = ''; w.dataset.at = '0 0'; w.append(p.cloneNode()); const o = area(w, 0, 'nt'); o.el.remove(); o.line.visible = false; return o }

  /* read the page and set where everything should move to */
  function show(first) {
    const s = svg(), state = box.dataset.state, [vx, vy, vw, vh] = s.getAttribute('viewBox').split(' ').map(Number), size = Math.max(vw, vh);
    if (!first) s.querySelectorAll('.sts a').forEach((a, i) => { home[i].a = a; home[i].has = a.classList.contains('has') });
    const old = view?.state;
    if (state !== old || first) {
      drop(areas); local.clear(); areas = [...s.querySelectorAll('.ds a')].map(a => area(a, size, 'district')); areas.forEach((o, i) => { local.add(o.mesh); if (o.pin) local.add(o.pin); o.h = size * .012; o.wait = still ? 0 : i * .012; o.c = o.c.map((c, k) => c.copy(col.far[k])) });
      to.a = 0;
    } else { const l = s.querySelectorAll('.ds a'); areas.forEach((o, i) => { o.a = l[i]; o.has = l[i].classList.contains('has') }) }
    if (first) home.forEach((o, i) => { o.wait = still ? 0 : .15 + i * .022; o.h = .5 });
    view = { state, size, x: vx + vw / 2 - CX, z: vy + vh / 2 - CY, vw, vh, edge: (state ? areas : home).filter(o => o.name).flatMap(o => o.edge) }; box.classList.toggle('in', !!state); over = null; fit(); paint(); if (first || still) Object.assign(at, to); wake();
  }
  function fit() {
    if (!view) return; W = stage.clientWidth; H = stage.clientHeight; if (!W || !H) return;
    gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    /* move back until every corner is in the picture, then centre it */
    const p = new PerspectiveCamera(FOV, cam.aspect, 1, 9000), w = new Vector3(), hi = view.size * (view.state ? .05 : .04); to.x = view.x; to.z = view.z; to.d = view.size * 2;
    for (let i = 0; i < 14; i++) {
      p.position.set(to.x, Math.cos(TILT) * to.d, to.z + Math.sin(TILT) * to.d); p.lookAt(to.x, 0, to.z); p.updateMatrixWorld();
      let x = 0, lo = 9, up = -9; for (const y of [0, hi]) for (const q of view.edge) { w.set(q[0], y, q[1]).project(p); x = Math.max(x, Math.abs(w.x)); lo = Math.min(lo, w.y); up = Math.max(up, w.y) }
      to.z -= (lo + up) / 2 * to.d * Math.tan(FOV * Math.PI / 360) / Math.cos(TILT); to.d *= Math.max(x, (up - lo) / 2) / (view.state ? .84 : .97);
    }
  }
  function paint() {
    const u = view.size, inside = !!view.state;
    home.forEach(o => {
      const me = inside && o.name === view.state; o.gone = me && areas.length > 0; o.line.material = inside ? pale : ink; o.mesh.castShadow = !inside;
      if (o.kind === 'nt') { o.th = inside ? u * .004 : 33; o.tc = col.nt; return }
      const hot = o === over || o === focus; o.th = inside ? u * (hot ? .016 : .008) : (o.low ? 9 : o.has ? 50 : 34) + (hot ? 26 : 0); o.tc = inside ? (hot ? col.over : col.far) : hot ? (o.has ? col.overHas : col.over) : o.has ? col.has : col.plain; if (o.pin) o.pin.visible = !inside;
    });
    areas.forEach(o => { const on = o.a.hasAttribute('aria-current'), hot = o === over || o === focus; o.on = on; o.th = u * (on ? .09 : o.has ? .075 : .05) + (hot && !on ? u * .03 : 0); o.tc = on ? col.on : hot ? (o.has ? col.overHas : col.over) : o.has ? col.has : col.plain });
  }

  /* The states are built a few at a time, so scrolling stays smooth meanwhile. Until then the flat map and its links work. */
  const rest = () => new Promise(r => setTimeout(r)), add = o => { home.push(o); nation.add(o.mesh); if (o.pin) nation.add(o.pin) };
  let t0 = performance.now();
  for (const a of svg().querySelectorAll('.sts a')) { add(area(a, 1000, 'state')); if (performance.now() - t0 > 6) { await rest(); t0 = performance.now() } }
  add(neutral()); await rest();

  const v = new Vector3(), ray = new Raycaster(), all = () => [...areas, ...home.filter(o => o.name && !o.gone)];
  const screen = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2] };
  const top = o => o.pin?.visible ? o.h + o.top : o.h;
  function labels() {
    const list = (view.state ? areas : home).filter(o => o.name).sort((p, q) => q.w * q.g - p.w * p.g), taken = [], scale = H / (2 * Math.tan(FOV * Math.PI / 360) * at.d), show = focus ?? over ?? areas.find(o => o.on);
    if (view.state) home.forEach(o => o.el.classList.remove('v'));
    let tb = null;
    if (show) { if (tip.dataset.n !== show.name) { tip.textContent = tip.dataset.n = show.name; tip.ww = tip.offsetWidth; tip.hh = tip.offsetHeight } const [x, y] = screen(show.x, top(show), show.z), px = Math.max(tip.ww / 2 + 4, Math.min(W - tip.ww / 2 - 4, x)), py = Math.max(4, y - tip.hh - 14); tip.style.transform = `translate(${px - tip.ww / 2}px,${py}px)`; tb = [px - tip.ww / 2, py, px + tip.ww / 2, py + tip.hh + 8]; taken.push(tb) }
    tip.classList.toggle('v', !!show);
    for (const o of list) {
      o.ww ??= o.el.offsetWidth; o.hh ??= o.el.offsetHeight; let ok = false;
      if (o !== show && !o.pin && o.ww < o.w * scale * 1.05 && o.hh < o.g * scale * .8) for (const [i, j] of [[0, 0], [0, .1], [0, -.1], [-.1, 0], [.1, 0], [-.14, .1], [.14, -.1], [0, .2], [0, -.2]]) {
        const [x, y] = screen(o.x + i * o.w, o.h, o.z + j * o.g), r = [x - o.ww / 2 - 2, y - o.hh / 2, x + o.ww / 2 + 2, y + o.hh / 2]; if (taken.some(b => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1])) continue;
        ok = true; taken.push(r); o.el.style.transform = `translate(${x - o.ww / 2}px,${y - o.hh / 2}px)`; o.el.dataset.c = o.on ? 'on' : o.has ? 'has' : ''; break;
      }
      /* few and small, as in Puducherry: the name stands above the place */
      if (!ok && o !== show && view.state && areas.length < 7) { const [x, y] = screen(o.x, top(o), o.z), r = [x - o.ww / 2, y - o.hh - 5, x + o.ww / 2, y - 5]; if (!taken.some(b => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1])) { ok = true; taken.push(r); o.el.style.transform = `translate(${r[0]}px,${r[1]}px)`; o.el.dataset.c = '' } }
      o.el.classList.toggle('v', ok);
    }
  }
  let shade = '';
  function draw() {
    const s = at.d * .42; cam.position.set(at.x + Math.sin(at.a) * Math.sin(TILT) * at.d, Math.cos(TILT) * at.d, at.z + Math.cos(at.a) * Math.sin(TILT) * at.d); cam.near = at.d * .3; cam.far = at.d * 4; cam.updateProjectionMatrix(); cam.lookAt(at.x, 0, at.z); cam.updateMatrixWorld();
    sun.position.set(at.x - s * .75, s * 1.7, at.z - s * .55); sun.target.position.set(at.x, 0, at.z); const q = sun.shadow.camera; q.left = q.bottom = -s; q.right = q.top = s; q.near = s * .2; q.far = s * 4; q.updateProjectionMatrix(); sun.shadow.normalBias = at.d * .0004;
    for (const o of [...home, ...areas]) { o.mesh.visible = !o.gone; o.mesh.scale.y = o.h; o.mats.forEach((m, i) => m.color.copy(o.c[i])); if (o.pin) o.pin.position.y = o.h }
    const key = [at.x, at.z, at.d, ...[...home, ...areas].map(o => o.gone ? 0 : o.h)].join(); if (key !== shade) { shade = key; gl.shadowMap.needsUpdate = true }
    gl.render(scene, cam); labels();
  }
  let raf = 0, last = 0, ready = false;
  const wake = () => { if (!raf && ready) { last = performance.now(); raf = requestAnimationFrame(tick) } };
  function tick(now) {
    const dt = Math.min(.05, (now - last) / 1000), k = still ? 1 : 1 - Math.exp(-dt * 5.5), q = still ? 1 : 1 - Math.exp(-dt * 10); last = now; let go = false;
    for (const f of ['x', 'z', 'd', 'a']) { const e = to[f] - at[f]; if (Math.abs(e) > (f === 'a' ? .0005 : view.size * .0004)) { at[f] += e * k; go = true } else at[f] = to[f] }
    for (const o of [...home, ...areas]) {
      if (o.wait > 0) { o.wait -= dt; go = true; continue }
      const e = o.th - o.h; if (Math.abs(e) > view.size * .0002) { o.h += e * q; go = true } else o.h = o.th;
      o.c.forEach((c, i) => { const t = o.tc[i], e = Math.abs(c.r - t.r) + Math.abs(c.g - t.g) + Math.abs(c.b - t.b); if (e > .004) { c.lerp(t, q); go = true } else c.copy(t) });
    }
    draw(); raf = go ? requestAnimationFrame(tick) : 0;
  }

  function hit(e) {
    const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) * W / b.width, y = (e.clientY - b.top) * H / b.height, scale = H / (2 * Math.tan(FOV * Math.PI / 360) * at.d);
    let near = null, best = e.pointerType === 'touch' ? 22 : 13;
    for (const o of view.state ? areas : home) if (o.name && Math.min(o.w, o.g) * scale < 26) { const [px, py] = screen(o.x, top(o), o.z), d = Math.hypot(px - x, py - y); if (d < best) { best = d; near = o } }
    if (near) return near;
    ray.setFromCamera(new Vector2(x / W * 2 - 1, 1 - y / H * 2), cam);
    const l = all().flatMap(o => o.pin?.visible ? [o.mesh, ...o.pin.children] : [o.mesh]);
    return ray.intersectObjects(l, false).find(i => i.object.userData.o)?.object.userData.o ?? null;
  }
  const light = o => { if (o === over) return; over = o; cv.classList.toggle('hit', !!o); paint(); wake() };
  let down = null, move = null;
  cv.addEventListener('pointerdown', e => { if (e.button) return; down = { x: e.clientX, y: e.clientY, a: to.a, far: false }; });
  addEventListener('pointermove', e => {
    if (down) { const dx = e.clientX - down.x; if (!down.far && Math.hypot(dx, e.clientY - down.y) > 7) { down.far = true; cv.classList.add('turn'); try { cv.setPointerCapture(e.pointerId) } catch {} } if (down.far) { to.a = Math.max(-1, Math.min(1, down.a - dx / W * 1.8)); wake() } return }
    if (e.target !== cv || e.pointerType === 'touch') return; if (!move) requestAnimationFrame(() => { const m = move; move = null; if (m) light(hit(m)) }); move = e;
  });
  const up = e => { const d = down; down = null; cv.classList.remove('turn'); if (d && !d.far && e.type === 'pointerup' && e.target === cv) { const o = hit(e); if (o) open(o.a.getAttribute('href')) } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { move = null; if (!down) light(null) });
  box.querySelectorAll('[data-turn]').forEach(b => b.addEventListener('click', () => { to.a = Math.max(-1, Math.min(1, to.a + b.dataset.turn * .35)); wake() }));
  /* the links stay under the picture for the keyboard and for screen readers */
  stage.addEventListener('focusin', e => { const a = e.target.closest?.('a[data-n]'); if (a?.matches(':focus-visible')) { focus = [...areas, ...home].find(o => o.a === a) ?? null; paint(); wake() } });
  stage.addEventListener('focusout', () => { if (focus) { focus = null; paint(); wake() } });

  /* on the chapters page the map stays and only the words change */
  const parts = ['map-head', 'map-act', 'map-teams'];
  async function open(url, push = true) {
    if (!live) { location.href = url; return }
    if (busy) return; busy = true;
    try {
      const r = await fetch(url, { headers: { accept: 'text/html' } }); if (!r.ok) throw 0; const d = new DOMParser().parseFromString(await r.text(), 'text/html'), m = d.querySelector('.m3'); if (!m) throw 0;
      const key = document.activeElement?.closest('a[data-n],select[name]'), sel = key && (key.name ? `select[name=${key.name}]` : '#map-head h1');
      svg().replaceWith(document.adoptNode(m.querySelector('svg.flat'))); box.dataset.state = m.dataset.state;
      for (const id of parts) document.getElementById(id).replaceChildren(...[...d.getElementById(id).childNodes].map(n => document.adoptNode(n)));
      document.title = d.title; if (push) history.pushState(null, '', url); focus = null; show(false);
      if (sel) { const n = document.querySelector(sel); if (n && !n.name) n.tabIndex = -1; n?.focus({ preventScroll: true }) }
    } catch { location.href = url } finally { busy = false }
  }
  if (live) {
    document.addEventListener('click', e => { const a = e.target.closest?.('.m3 a[data-n],a[data-map]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); open(a.getAttribute('href')) });
    const send = f => { const q = new URLSearchParams([...new FormData(f)].filter(([, x]) => x)); return open('/chapters' + (q.size ? '?' + q : '')) };
    const act = document.getElementById('map-act');
    act.addEventListener('change', e => { const f = e.target.form; if (e.target.name === 'state' && f.elements.district) f.elements.district.value = ''; send(f) });
    act.addEventListener('submit', e => { e.preventDefault(); send(e.target).then(() => { const n = document.getElementById('map-teams'); n.tabIndex = -1; n.focus({ preventScroll: true }); n.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' }) }) });
    addEventListener('popstate', () => open(location.pathname + location.search, false));
  }
  cv.addEventListener('webglcontextlost', () => box.classList.remove('on'));
  new ResizeObserver(() => { fit(); Object.assign(at, { d: to.d }); wake() }).observe(stage);
  document.fonts?.ready.then(() => { [...home, ...areas].forEach(o => { o.ww = o.hh = undefined }); wake() });
  show(true); try { await gl.compileAsync(scene, cam) } catch {} ready = true; draw(); box.classList.add('on'); wake();
}
