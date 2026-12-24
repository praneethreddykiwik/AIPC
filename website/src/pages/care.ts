import { h, raw, day, when, plural, rupees } from '../html.ts';
import { page, options, back, str, need, num, type App, type C } from '../web.ts';
import { config, rules } from '../config.ts';
import { Oops } from '../questions.ts';
import { readForm } from '../media.ts';
import { checks, costKinds, incidents } from '../watch.ts';
import { keep, mostRows, read, template } from '../old-members.ts';
import { audit } from './office.ts';

const monthName = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** Looking after the site: its health, its costs, and the list of old members. */
export function carePages(app: App) {
  const health = async (c: C, error = '') => {
    need(c, 'health');
    const [k, l, costs, months, size] = await Promise.all([checks(c.db), incidents(c.db), c.db.q(`SELECT month, sum(rupees)::int n, string_agg(kind||' '||rupees, ', ' ORDER BY rupees DESC) parts FROM costs GROUP BY month ORDER BY month DESC LIMIT 12`),
      c.db.q(`SELECT to_char(d,'YYYY-MM') m FROM generate_series(date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata')-interval '11 months', date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata'), interval '1 month') d ORDER BY 1 DESC`),
      c.db.one(`SELECT (coalesce(sum(pg_total_relation_size(c.oid)),0)/1048576)::int mb FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=current_schema() AND c.relkind='r'`)]);
    const top = Math.max(1, ...costs.map(x => x.n)), bad = k.filter(x => x.bad).length;
    return page(c, { title: 'Health and costs', area: 'team', error, status: error ? 400 : 200, body: h`<h1>Health and costs</h1><p class="lead">We check these once a minute. Every admin gets one email when something goes wrong.</p>
${bad ? h`<p class="note bad"><b>${plural(bad, 'thing needs', 'things need')} attention.</b></p>` : h`<p class="note good">Everything we check is fine.</p>`}
<div class="grid three">${k.map(x => h`<div class="card"><h3>${x.name}</h3><p>${x.note}</p><span class="tag ${x.bad ? 'late' : x.off ? 'waiting' : 'solved'}">${x.bad ? 'Needs attention' : x.off ? 'Not connected' : 'Fine'}</span></div>`)}<div class="card"><h3>Database size</h3><p>${size!.mb} MB. Compare it with your plan.</p></div></div>
<p style="margin-top:24px">${config.alertUrl ? 'Alerts also go to your second alert address.' : 'If email itself breaks, an alert email cannot reach you. Your developer can add a second alert address.'} An outside service should also open the health page every minute, because a stopped website cannot send an alert.</p>
${l.length ? h`<h2>Alerts</h2><ul class="lines">${l.map(x => h`<li><span><b>${x.name}</b>. ${x.note} ${x.ended_at ? h`<small>Fine again ${when(x.ended_at)}</small>` : h`<span class="tag late">Still open</span>`}</span><time>${when(x.started_at)}</time></li>`)}</ul>` : ''}
<h2 id="costs">Monthly costs</h2><p>${rules.budget ? h`The limit is ${rupees(rules.budget)} a month.` : 'No monthly limit is set.'} <a href="/admin/settings">Change the limit</a></p>
${costs.length ? h`<div class="scroll"><table><thead><tr><th>Month</th><th>Total</th><th>Made of</th></tr></thead><tbody>${costs.map(x => h`<tr><td>${monthName(x.month)}</td><td><b>${rupees(x.n)}</b>${rules.budget && x.n > rules.budget ? h` <span class="tag late">Over the limit</span>` : ''}<span class="bar" aria-hidden="true"><i style="width:${x.n / top * 100}%"></i></span></td><td>${x.parts}</td></tr>`)}</tbody></table></div>` : h`<p>No costs written down yet.</p>`}
<form class="card form" method="post" action="/admin/health/costs"><h3>Write down a cost</h3><div class="grid two2"><label>Month<select name="month">${options(Object.fromEntries(months.map(x => [x.m, monthName(x.m)])), months[0].m)}</select></label><label>What for<select name="kind">${options(costKinds, '')}</select></label><label>Rupees<input name="rupees" type="number" min="0" max="10000000" required></label><label>Note (optional)<input name="note" maxlength="200" placeholder="Bill number"></label></div><button class="btn">Save</button><p class="fine">Saving the same month and kind again replaces the old amount.</p></form>` });
  };
  app.get('/admin/health', c => health(c));
  app.post('/admin/health/costs', async (c, b) => {
    const u = need(c, 'health'), month = str(b, 'month', 7), n = Number(b.rupees);
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month) || !costKinds.includes(b.kind)) return health(c, 'Choose a month and what the cost is for.');
    if (b.rupees === '' || !Number.isInteger(n) || n < 0 || n > 1e7) return health(c, 'Write the cost in whole rupees.');
    await c.db.tx(async t => { await t.q(`INSERT INTO costs(month,kind,rupees,note,by_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(month,kind) DO UPDATE SET rupees=excluded.rupees,note=excluded.note,by_id=excluded.by_id,updated_at=now()`, [month, b.kind, n, str(b, 'note'), u.id]); await audit(t, u.id, 'saved cost', `${b.kind}, ${month}: ${rupees(n)}`, str(b, 'note')) });
    return back(c, '/admin/health', 'saved');
  });

  // ---------- Old members ----------
  const list = async (c: C, error = '') => {
    need(c, 'oldmembers');
    const l = await c.db.q(`SELECT i.*, u.name who, count(o.id)::int n, count(o.claimed_at)::int used FROM imports i LEFT JOIN users u ON u.id=i.by_id LEFT JOIN old_members o ON o.import_id=i.id GROUP BY i.id,u.name ORDER BY i.id DESC LIMIT 50`);
    return page(c, { title: 'Old members', area: 'team', error, status: error ? 400 : 200, body: h`<h1>Old members</h1><p class="lead">Bring in the member list AIPC had before this website. Nobody gets an account or an email from it. When a person signs in with the same email, we ask if the membership is theirs.</p>
<form class="card form" method="post" enctype="multipart/form-data"><h2>Add a list</h2><label>CSV file<input type="file" name="file" accept=".csv,text/csv" required><small>Up to ${mostRows.toLocaleString('en-IN')} people. <a href="/admin/old-members/template.csv" download>Download the empty form</a>. In Excel, choose “CSV UTF-8”.</small></label><label class="tick"><input type="checkbox" name="agreed" value="1" required><span>AIPC may use these details here, and I have removed people who asked to leave.</span></label><button class="btn">Check the list</button></form>
${l.length ? h`<h2>Lists</h2>${l.map(x => h`<a class="card link qrow" href="/admin/old-members/${x.id}"><div><h3>${x.name}</h3><p>${plural(x.n, 'person', 'people')}, ${x.used} signed in and confirmed. ${x.who ?? 'A former colleague'}, ${day(x.created_at)}.</p></div><span class="tag ${x.added_at ? 'solved' : 'new'}">${x.added_at ? 'Added' : 'Not added yet'}</span></a>`)}` : ''}` });
  };
  app.get('/admin/old-members', c => list(c));
  app.get('/admin/old-members/template.csv', c => { need(c, 'oldmembers'); return c.reply.type('text/csv; charset=utf-8').header('Content-Disposition', 'attachment; filename="old-members.csv"').send(template) });
  app.raw.post('/admin/old-members', async req => {
    const c = (req as any).ctx as C, u = need(c, 'oldmembers');
    try {
      const { v, file, fileName } = await readForm(req);
      if (!file || v.agreed !== '1') return list(c, 'Choose a CSV file and tick the box.');
      const r = await read(c.db, file), id = await keep(c.db, u.id, fileName.replace(/[^\w. -]/g, '_').slice(-80) || 'list.csv', r);
      return back(c, '/admin/old-members/' + id);
    } catch (e) { if (e instanceof Oops && e.code === 400) return list(c, e.message); throw e }
  });
  app.get('/admin/old-members/:id', async (c, _b, p) => {
    need(c, 'oldmembers');
    const x = await c.db.one(`SELECT *, bad::text badly FROM imports WHERE id=$1`, [num(p.id)]); if (!x) throw new Oops('List not found.', 404);
    const l = await c.db.q(`SELECT *, ends_on::text ends FROM old_members WHERE import_id=$1 ORDER BY id LIMIT 100`, [x.id]), n = (await c.db.one(`SELECT count(*)::int n, count(claimed_at)::int used FROM old_members WHERE import_id=$1`, [x.id]))!, bad = JSON.parse(x.badly) as { line: number; why: string }[];
    return page(c, { title: x.name, area: 'team', body: h`<p><a href="/admin/old-members">Back to old members</a></p><h1>${x.name}</h1><p class="lead">${plural(n.n, 'person', 'people')} ready. ${bad.length ? `${plural(bad.length, 'line')} left out.` : 'Every line was good.'}</p>
${bad.length ? h`<details class="card" open><summary>Lines we left out</summary><ul class="lines">${bad.map(b => h`<li><span>Line ${b.line}. ${b.why}</span></li>`)}</ul><p>Correct them in a new file and add it as another list.</p></details>` : ''}
<div class="row">${!x.added_at && n.n ? h`<form method="post" action="/admin/old-members/${x.id}/add"><button class="btn">Add ${plural(n.n, 'person', 'people')}</button></form>` : ''}${n.used < n.n || !n.n ? h`<form method="post" action="/admin/old-members/${x.id}/remove"><label class="tick"><input type="checkbox" name="sure" value="1" required><span>Delete these details. People who already confirmed stay members.</span></label><button class="btn line">Remove this list</button></form>` : ''}</div>
${l.length ? h`<div class="scroll"><table><thead><tr><th>Number</th><th>Name</th><th>Email</th><th>Valid until</th><th>Status</th></tr></thead><tbody>${l.map(o => h`<tr><td>${o.number}</td><td>${o.name || '–'}</td><td>${o.email.replace(/^(.).*?(@.*)$/, '$1•••$2')}</td><td>${day(o.ends)}</td><td>${o.claimed_at ? 'Confirmed' : 'Not signed in yet'}</td></tr>`)}</tbody></table></div>${n.n > 100 ? h`<p class="fine">This shows the first 100.</p>` : ''}` : ''}` });
  });
  app.post('/admin/old-members/:id/add', async (c, _b, p) => {
    const u = need(c, 'oldmembers'), id = num(p.id);
    await c.db.tx(async t => { const x = await t.one(`UPDATE imports SET added_at=now() WHERE id=$1 AND added_at IS NULL RETURNING name`, [id]); if (!x) throw new Oops('This list is already added.', 409); await audit(t, u.id, 'added old members', `${x.name}, list ${id}`) });
    return back(c, '/admin/old-members/' + id, 'done');
  });
  app.post('/admin/old-members/:id/remove', async (c, b, p) => {
    const u = need(c, 'oldmembers'), id = num(p.id); if (b.sure !== '1') throw new Oops('Tick the box to delete the list.');
    await c.db.tx(async t => {
      const x = await t.one(`SELECT name FROM imports WHERE id=$1 FOR UPDATE`, [id]); if (!x) throw new Oops('List not found.', 404);
      await t.q(`DELETE FROM old_members WHERE import_id=$1 AND claimed_at IS NULL`, [id]);
      if (!await t.one(`SELECT 1 FROM old_members WHERE import_id=$1`, [id])) await t.q(`DELETE FROM imports WHERE id=$1`, [id]);
      await audit(t, u.id, 'removed old members', `${x.name}, list ${id}`);
    });
    return back(c, '/admin/old-members', 'removed');
  });
}
