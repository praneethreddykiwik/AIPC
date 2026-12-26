import { h, prose, when, type Raw } from '../html.ts';
import { back, str, type App, type C } from '../web.ts';
import * as Qn from '../questions.ts';
import { redact } from '../assist.ts';
import { clean } from './members.ts';
import type { Row } from '../db.ts';

/**
 * The community side of a question. Members talk about it, without a name, while the expert works.
 * A question goes there when it is sent, unless the person kept it private. They can still show it later, or take it back. The private conversation itself never leaves this page.
 */

export async function sharePart(c: C, q: Row): Promise<Raw | string> {
  const top = await c.db.one(`SELECT * FROM talks WHERE question_id=$1`, [q.id]);
  if (!top) {
    if (q.urgent || q.status === 'closed') return '';
    const first = await c.db.one(`SELECT body FROM messages WHERE question_id=$1 AND side='visitor' ORDER BY id LIMIT 1`, [q.id]);
    return h`<details class="card sup"><summary>Show it to verified members</summary><p>Members can read a short text and share what they know. Your reviewed answer from AIPC still comes here.</p><form class="form" method="post" action="/questions/${q.ref}/members"><label>Title<input name="title" required minlength="8" maxlength="140" value="${redact(q.title, [q.name])}"></label><label>What members will read<textarea name="text" rows="5" required minlength="20" maxlength="3000">${redact(first?.body ?? '', [q.name])}</textarea></label><p class="fine">We took out the private details we could find. Read it again. Leave out names, places and anything that shows who you are.</p><label class="tick"><input type="checkbox" name="agree" value="1" required><span>${Qn.shareWording}</span></label><button class="btn line">Show it to members</button></form></details>`;
  }
  const l = await c.db.q(`SELECT t.*,CASE WHEN t.asker THEN 'You' WHEN u.show_name AND u.name<>'' THEN u.name ELSE 'A member' END who,CASE WHEN t.asker THEN '' ELSE u.profession END profession FROM talks t LEFT JOIN users u ON u.id=t.author_id WHERE t.parent_id=$1 AND t.hidden_at IS NULL ORDER BY t.id`, [top.id]);
  return h`<section class="chat gl room" id="members"><div class="ctop"><div><h2>Members’ discussion</h2><small>Members see this without your name. AIPC has not checked these replies.</small></div></div>${top.hidden_at ? h`<p class="note bad"><b>The office team hid your text:</b> ${top.hidden_why}</p>` : ''}
<div class="log" tabindex="0" aria-label="Replies from members"><div class="m u"><div data-as-written>${prose(top.body)}</div></div>${l.length ? l.map(x => h`<div class="m ${x.asker ? 'u' : 'a'}"><b>${[x.who, x.profession].filter(Boolean).join(', ')}</b><div data-as-written>${prose(x.body)}</div><time>${when(x.created_at)}</time></div>`) : h`<div class="m n">No replies yet. We email you when someone writes.</div>`}</div>
${top.closed_at || top.hidden_at ? h`<p>Members can no longer reply.</p>` : h`<form class="say" method="post" action="/questions/${q.ref}/members/reply"><textarea name="body" rows="2" required maxlength="3000" aria-label="Write to the members" placeholder="Write to the members"></textarea><button class="btn">Send</button></form><form method="post" action="/questions/${q.ref}/members/stop"><button class="btn line small">Take it back from the members</button></form>`}</section>`;
}

export function sharePages(app: App, mine: (c: C, ref: string) => Promise<Row>, show: (c: C, q: Row, error?: string) => unknown) {
  const act = (path: string, fn: (c: C, q: Row, b: Record<string, any>) => Promise<unknown>) => app.post('/questions/:ref/members' + path, async (c, b, p) => {
    const q = await mine(c, p.ref);
    try { await fn(c, q, b) } catch (e) { if (e instanceof Qn.Oops && e.code !== 403) return show(c, q, e.message); throw e }
    return back(c, '/questions/' + q.ref, path === '/stop' ? 'removed' : 'sent');
  });
  act('', async (c, q, b) => {
    const title = str(b, 'title', 140), text = str(b, 'text', 3000);
    if (b.agree !== '1') throw new Qn.Oops('Please tick the box if you want members to read this.');
    clean(title, 8); clean(text, 20);
    if ([title, text].some(x => redact(x, [q.name]) !== x)) throw new Qn.Oops('Your name is still in the text. Please take it out.');
    if (q.urgent || Qn.soundsUrgent(text)) throw new Qn.Oops('This sounds urgent, so please do not wait for members. In danger, call 112. Our team sees your question first.');
    await c.db.tx(async t => {
      const now = await t.one(`SELECT status FROM questions WHERE id=$1 FOR UPDATE`, [q.id]); if (now!.status === 'closed') throw new Qn.Oops('This question is closed.');
      if (!await t.one(`INSERT INTO talks(title,subject,author_id,body,question_id,asker) VALUES($1,$2,$3,$4,$5,true) ON CONFLICT DO NOTHING RETURNING id`, [title, q.subject, c.user?.id ?? null, text, q.id])) throw new Qn.Oops('Members can already read this question.');
      await Qn.agree(t, q.email, 'Shown to members', Qn.shareWording, q.ref);
    });
  });
  act('/reply', async (c, q, b) => {
    const body = str(b, 'body', 3000); clean(body, 3);
    if (redact(body, [q.name]) !== body) throw new Qn.Oops('Your name is in the text. Please take it out.');
    if (!await c.db.one(`INSERT INTO talks(parent_id,author_id,body,asker) SELECT id,author_id,$2::text,true FROM talks WHERE question_id=$1 AND closed_at IS NULL AND hidden_at IS NULL RETURNING id`, [q.id, body])) throw new Qn.Oops('Members can no longer reply here.');
  });
  act('/stop', async (c, q) => {
    await c.db.tx(async t => {
      const top = await t.one(`SELECT id,(SELECT count(*)::int FROM talks r WHERE r.parent_id=t.id AND NOT r.asker) n FROM talks t WHERE question_id=$1 AND closed_at IS NULL FOR UPDATE`, [q.id]); if (!top) return;
      // The owner's own words go. Members' replies stay for the owner to read.
      if (!top.n) await t.q(`DELETE FROM talks WHERE id=$1`, [top.id]);
      else { await t.q(`UPDATE talks SET title='A question that was taken back',body='The person took this question back.',closed_at=now() WHERE id=$1`, [top.id]); await t.q(`UPDATE talks SET body='The person took this back.' WHERE parent_id=$1 AND asker`, [top.id]) }
      await t.q(`UPDATE consents SET withdrawn_at=now() WHERE email=$1 AND ref=$2 AND kind='Shown to members' AND withdrawn_at IS NULL`, [q.email, q.ref]);
    });
  });
}
