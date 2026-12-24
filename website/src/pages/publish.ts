import { h, raw, prose, day, when } from '../html.ts';
import { page, hero, options, back, str, need, num, type App, type C } from '../web.ts';
import { Oops } from '../questions.ts';
import { dropPhoto, readForm, savePhoto } from '../media.ts';
import { sitePage, sitePages } from '../site.ts';
import { audit } from './office.ts';
import type { Row } from '../db.ts';

const isDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(+new Date(s));
/** Only full https links, so a page can never hold a script link or a hidden sign-in name. */
const videoLink = (s: string) => { try { const u = new URL(s); return u.protocol === 'https:' && !u.username && u.hostname.includes('.') ? u.href : '' } catch { return '' } };

export function publishPages(app: App) {
  // Photos and videos
  app.get('/office/media', async c => {
    need(c, 'pages');
    const l = await c.db.q(`SELECT * FROM media ORDER BY published, id DESC`);
    return page(c, { title: 'Photos and videos', area: 'team', body: h`<h1>Photos and videos</h1><p><a class="btn" href="/office/media/new?kind=photo">Add a photo</a> <a class="btn line" href="/office/media/new?kind=video">Add a video</a></p>${l.length ? l.map(m => h`<a class="card link qrow" href="/office/media/${m.id}">${m.photo ? h`<img class="thumb" src="/photo/${m.id}" alt="" loading="lazy">` : ''}<div class="grow"><h3>${m.title}</h3><p>${m.kind === 'photo' ? 'Photo' : 'Video'}${m.album ? `, ${m.album}` : ''}</p></div><span class="tag ${m.published ? 'solved' : 'new'}">${m.published ? 'Published' : 'Draft'}</span></a>`) : h`<div class="empty"><h2>Nothing here yet</h2></div>`}` });
  });
  const form = async (c: C, m: Row, error = '') => {
    const albums = await c.db.q(`SELECT DISTINCT album FROM media WHERE album<>'' ORDER BY album`), video = m.kind === 'video';
    return page(c, { title: video ? 'Video' : 'Photo', area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/office/media">Back to photos and videos</a></p><h1>${m.id ? 'Edit' : 'Add a'} ${video ? 'video' : 'photo'}</h1><form class="card form" method="post" enctype="multipart/form-data"><input type="hidden" name="kind" value="${m.kind}">
${m.photo ? h`<img class="big" src="/photo/${m.id}" alt="${m.title}">` : ''}${video ? h`<label>Link to the video<input name="url" type="url" required maxlength="500" value="${m.url}" placeholder="https://"><small>The video opens on its own website. AIPC should own the video or have permission to share it.</small></label>` : ''}
<label>${video ? 'Cover picture (optional)' : m.photo ? 'Replace the photo (optional)' : 'Photo'}<input type="file" name="file" accept=".jpg,.jpeg,.png,.webp"${video || m.photo ? '' : raw(' required')}><small>JPG, PNG or WebP, up to 10 MB. We remove hidden details such as where it was taken.</small></label>
<label>What does it show?<input name="title" required maxlength="140" value="${m.title}"><small>People who cannot see the picture hear this text.</small></label><label>More detail (optional)<input name="caption" maxlength="300" value="${m.caption}"></label>
<div class="grid two2"><label>Album (optional)<input name="album" maxlength="60" list="albums" value="${m.album}"></label><label>Date (optional)<input type="date" name="taken" value="${m.taken ?? ''}"></label></div><datalist id="albums">${options(albums.map(a => a.album))}</datalist>
<label class="tick"><input type="checkbox" name="agreed" value="1"><span>AIPC may use this, and everyone who can be recognised agreed to be shown.</span></label><div class="row"><button class="btn" name="do" value="publish">${m.published ? 'Save and keep published' : 'Publish'}</button><button class="btn line" name="do" value="draft">${m.published ? 'Take it down' : 'Save draft'}</button></div></form>
${m.id ? h`<details class="card"><summary><b>Delete for good</b></summary><form class="form" method="post" action="/office/media/${m.id}/delete"><label class="tick"><input type="checkbox" name="sure" value="1" required><span>I understand that this cannot be undone.</span></label><button class="btn danger">Delete</button></form></details>` : ''}` });
  };
  const blank = (kind: string) => ({ id: 0, kind, title: '', caption: '', album: '', url: '', photo: '', published: false });
  app.get('/office/media/:id', async (c, _b, p) => { need(c, 'pages'); if (p.id === 'new') return form(c, blank((c.req.query as any).kind === 'video' ? 'video' : 'photo')); const m = await c.db.one(`SELECT *, taken_on::text taken FROM media WHERE id=$1`, [num(p.id)]); if (!m) throw new Oops('Not found.', 404); return form(c, m) });
  app.raw.post('/office/media/:id', async req => {
    const c = (req as any).ctx as C, u = need(c, 'pages'), id = (req.params as any).id, { v, file } = await readForm(req);
    const old = id === 'new' ? blank(v.kind === 'video' ? 'video' : 'photo') : await c.db.one(`SELECT * FROM media WHERE id=$1`, [num(id)]);
    if (!old) throw new Oops('Not found.', 404);
    const m: Row = { ...old, title: str(v, 'title', 140), caption: str(v, 'caption', 300), album: str(v, 'album', 60), taken: str(v, 'taken', 10), url: str(v, 'url', 500) }, pub = v.do === 'publish', url = old.kind === 'video' ? videoLink(m.url) : '';
    if (!m.title) return form(c, m, 'Say what it shows.');
    if (old.kind === 'video' && !url) return form(c, m, 'Add the full link to the video. It starts with https://');
    if (old.kind === 'photo' && !file && !old.photo) return form(c, m, 'Choose a photo.');
    if (m.taken && !isDate(m.taken)) return form(c, m, 'Check the date.');
    if (pub && v.agreed !== '1') return form(c, m, 'Tick the box about permission before you publish.');
    let key = old.photo;
    if (file) try { key = await savePhoto(c.db, file) } catch (e) { if (e instanceof Oops) return form(c, m, e.message); throw e }
    const a = [m.title, m.caption, m.album, m.taken || null, key, url, pub];
    if (old.id) await c.db.q(`UPDATE media SET title=$2,caption=$3,album=$4,taken_on=$5,photo=$6,url=$7,published=$8 WHERE id=$1`, [old.id, ...a]);
    else await c.db.q(`INSERT INTO media(kind,title,caption,album,taken_on,photo,url,published) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [old.kind, ...a]);
    if (key !== old.photo) await dropPhoto(c.db, old.photo);
    await audit(c.db, u.id, `${pub ? 'published' : 'saved'} ${old.kind}`, m.title);
    return back(c, '/office/media', pub ? 'published' : 'saved');
  });
  app.post('/office/media/:id/delete', async (c, b, p) => {
    const u = need(c, 'pages'); if (b.sure !== '1') throw new Oops('Tick the box to delete it.');
    const m = await c.db.one(`DELETE FROM media WHERE id=$1 RETURNING *`, [num(p.id)]); if (!m) throw new Oops('Not found.', 404);
    await dropPhoto(c.db, m.photo); await audit(c.db, u.id, 'deleted ' + m.kind, m.title);
    return back(c, '/office/media', 'removed');
  });

  // Site pages. Every save is a new version, so nothing is lost.
  const known = (slug: string) => { if (!Object.hasOwn(sitePages, slug)) throw new Oops('Page not found.', 404); return sitePages[slug] };
  app.get('/office/pages', async c => {
    need(c, 'pages');
    const l = await Promise.all(Object.keys(sitePages).map(async slug => ({ slug, ...await sitePage(c.db, slug) } as Row)));
    return page(c, { title: 'Site pages', area: 'team', body: h`<h1>Site pages</h1><p class="lead">Change the words on these pages. We keep every older version.</p>${l.map(x => h`<a class="card link qrow" href="/office/pages/${x.slug}"><div><h3>${sitePages[x.slug].name}</h3><p>${x.created_at ? `Changed ${when(x.created_at)} by ${x.editor ?? 'a former colleague'}` : 'First version'}</p></div></a>`)}` });
  });
  const editor = async (c: C, slug: string, x: Row, error = '', preview = false) => {
    const s = known(slug), old = await c.db.q(`SELECT p.id,p.created_at,u.name FROM pages p LEFT JOIN users u ON u.id=p.editor_id WHERE slug=$1 ORDER BY p.id DESC OFFSET 1 LIMIT 10`, [slug]);
    return page(c, { title: s.name, area: 'team', error, status: error ? 400 : 200, body: h`<p><a href="/office/pages">Back to site pages</a></p><h1>${s.name}</h1><p><a href="${s.url}">See the page</a></p>
${preview ? h`<section class="card" aria-label="Preview"><small>Preview. Nothing is saved yet.</small><h2>${x.title}</h2><p>${x.lead}</p><div class="prose">${prose(x.body, true)}</div></section>` : ''}
<form class="card form" method="post"><label>${slug === 'chairman' ? 'Name' : 'Heading'}<input name="title" required maxlength="140" value="${x.title}"></label><label>${slug === 'chairman' ? 'Position' : 'One line under the heading'}<input name="lead" required maxlength="240" value="${x.lead}"></label><label>Text<textarea name="body" rows="16" required maxlength="15000">${x.body}</textarea><small>Leave an empty line between paragraphs. “## ” makes a heading. “- ” makes a list. [words](/join) makes a link.</small></label><label class="tick"><input type="checkbox" name="agreed" value="1"><span>AIPC has approved this text.</span></label><div class="row"><button class="btn" name="do" value="publish">Publish</button><button class="btn line" name="do" value="preview">Preview</button></div></form>
${slug === 'chairman' ? h`<form class="card form" method="post" action="/office/pages/chairman/photo" enctype="multipart/form-data"><h2>Photo</h2>${x.photo ? h`<img class="ph small" src="/chairman/photo?v=${x.id}" alt="${x.title}">` : h`<p>No photo yet.</p>`}<label>New photo<input type="file" name="file" accept=".jpg,.jpeg,.png,.webp"><small>JPG, PNG or WebP, up to 10 MB.</small></label><label class="tick"><input type="checkbox" name="agreed" value="1"><span>AIPC has approved this photo.</span></label><div class="row"><button class="btn" name="do" value="save">Use this photo</button>${x.photo ? h`<button class="btn line" name="do" value="remove">Remove photo</button>` : ''}</div></form>` : ''}
${old.length ? h`<h2>Older versions</h2><ul class="lines">${old.map(o => h`<li><span>${when(o.created_at)}, ${o.name ?? 'a former colleague'}</span><form method="post" action="/office/pages/${slug}/restore/${o.id}"><button class="btn line small">Bring back</button></form></li>`)}</ul>` : ''}` });
  };
  const put = (c: C, slug: string, x: Row, who: number) => c.db.q(`INSERT INTO pages(slug,title,lead,body,photo,editor_id) VALUES($1,$2,$3,$4,$5,$6)`, [slug, x.title, x.lead, x.body, x.photo ?? '', who]);
  app.get('/office/pages/:slug', async (c, _b, p) => { need(c, 'pages'); known(p.slug); return editor(c, p.slug, await sitePage(c.db, p.slug)) });
  app.post('/office/pages/:slug', async (c, b, p) => {
    const u = need(c, 'pages'), s = known(p.slug), x: Row = { ...await sitePage(c.db, p.slug), title: str(b, 'title', 140), lead: str(b, 'lead', 240), body: str(b, 'body', 15000) };
    if (!x.title || !x.lead || !x.body) return editor(c, p.slug, x, 'Fill in every part.');
    if (b.do === 'preview') return editor(c, p.slug, x, '', true);
    if (b.agreed !== '1') return editor(c, p.slug, x, 'Tick the box to say that AIPC approved the text.');
    await put(c, p.slug, x, u.id); await audit(c.db, u.id, 'changed page', s.name);
    return back(c, '/office/pages/' + p.slug, 'published');
  });
  app.raw.post('/office/pages/chairman/photo', async req => {
    const c = (req as any).ctx as C, u = need(c, 'pages'), { v, file } = await readForm(req), x = await sitePage(c.db, 'chairman');
    if (v.do === 'remove') await put(c, 'chairman', { ...x, photo: '' }, u.id);
    else {
      if (!file || v.agreed !== '1') return editor(c, 'chairman', x, 'Choose a photo and tick the box to say that AIPC approved it.');
      try { await put(c, 'chairman', { ...x, photo: await savePhoto(c.db, file, 900) }, u.id) } catch (e) { if (e instanceof Oops) return editor(c, 'chairman', x, e.message); throw e }
    }
    await audit(c.db, u.id, 'changed page', 'Chairman’s photo');
    return back(c, '/office/pages/chairman', 'published');
  });
  app.post('/office/pages/:slug/restore/:id', async (c, _b, p) => {
    const u = need(c, 'pages'), s = known(p.slug), x = await c.db.one(`SELECT * FROM pages WHERE slug=$1 AND id=$2`, [p.slug, num(p.id)]); if (!x) throw new Oops('Version not found.', 404);
    await put(c, p.slug, x, u.id); await audit(c.db, u.id, 'brought back page', s.name);
    return back(c, '/office/pages/' + p.slug, 'published');
  });
}
