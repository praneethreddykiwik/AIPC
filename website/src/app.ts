import zlib from 'node:zlib';
import Fastify from 'fastify';
import compress from '@fastify/compress';
import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import multipart from '@fastify/multipart';
import fstatic from '@fastify/static';
import { join } from 'node:path';
import type { Db } from './db.ts';
import { config } from './config.ts';
import { loadUser } from './auth.ts';
import { translator } from './i18n.ts';
import { h } from './html.ts';
import { page, hero, back, type App, type C } from './web.ts';
import { Oops } from './questions.ts';
import { publicPages } from './pages/public.ts';
import { askPages } from './pages/ask.ts';
import { accountPages } from './pages/account.ts';
import { teamPages } from './pages/team.ts';
import { officePages, demoPages } from './pages/office.ts';
import { publishPages } from './pages/publish.ts';
import { adminPages } from './pages/admin.ts';
import { peoplePages } from './pages/people.ts';
import { memberPages } from './pages/members.ts';
import { communityPages } from './pages/community.ts';
import { offerPages } from './pages/offers.ts';
import { rolePages } from './pages/roles.ts';
import { growPages } from './pages/grow.ts';
import { civicPages } from './pages/civic.ts';
import { networkPages } from './pages/network.ts';
import { profilePages } from './pages/profile.ts';
import { supportPages } from './pages/support.ts';
import { carePages } from './pages/care.ts';
import { slip } from './watch.ts';
import { morePages } from './pages/more.ts';

/** Simple limits for one server. Use a shared store if the site runs on several. */
const limits: [RegExp, number, number][] = [[/^\/community(\/|$)/, 200, 60], [/^\/signin$/, 8, 15], [/^\/signin\/code$/, 20, 15], [/^\/signin\/backup$/, 10, 15], [/^\/ask$/, 10, 60], [/^\/complaints$/, 5, 60], [/^\/support$/, 8, 60], [/^\/api\/help$/, 30, 60], [/^\/account\/verification$/, 10, 60], [/^\/account\/photo$/, 20, 60], [/^\/account\/safety/, 10, 15], [/^\/questions\/[^/]+\/support$/, 10, 60], [/^\/questions\/[^/]+\/members$/, 20, 60], [/^\/(members|mentors|policy|events)(\/|$)/, 40, 60], [/^\/account\/(roles|company)/, 20, 60]];

export async function build(db: Db, opts: { log?: boolean; limit?: boolean } = {}) {
  const f = Fastify({ logger: opts.log ? { level: 'warn' } : false, bodyLimit: 256 * 1024, ...(config.trustProxy ? { trustProxy: ((_a: string, hop: number) => hop < config.trustProxy) } : {}), routerOptions: { ignoreTrailingSlash: true } });
  const hits = new Map<string, { n: number; until: number }>();
  await f.register(cookie); await f.register(formbody); await f.register(multipart);
  await f.register(compress, { threshold: 1024, encodings: ['br', 'gzip'], brotliOptions: { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } } });
  await f.register(fstatic, { root: join(config.root, 'public'), prefix: '/static/', preCompressed: true, cacheControl: false });

  f.addHook('onRequest', async (req, reply) => {
    reply.headers({
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      ...(config.secure ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
    });
    const path = req.url.split('?')[0];
    if (path.startsWith('/static/')) {
      // An address with ?v= changes when the file does (see asset() in web.ts), so browsers may keep it for good.
      reply.header('Cache-Control', /[?&]v=/.test(req.url) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600, stale-while-revalidate=86400');
      return;
    }
    const lang = req.cookies.aipc_lang === 'te' ? 'te' : 'en';
    const c: C = { req, reply, db, user: await loadUser(req.method === 'GET' || req.method === 'HEAD' ? db.brief : db, req.cookies.aipc_s), lang, t: translator(lang), path };
    (req as any).ctx = c;
    if (req.method === 'GET' || req.method === 'HEAD') return;
    // Forms work only from this site's own pages.
    const site = req.headers['sec-fetch-site'], origin = req.headers.origin;
    let ok = !site || site === 'same-origin' || site === 'none';
    if (origin) try { ok &&= new URL(origin).host === req.headers.host } catch { ok = false }
    if (!origin && !site) ok = false;
    if (!ok) throw new Oops('This form came from another place. Open the page again and retry.', 403);
    const rule = opts.limit !== false && limits.find(l => l[0].test(path));
    if (rule) {
      const k = (config.visitorHeader && String(req.headers[config.visitorHeader] ?? '') || req.ip) + rule[0].source, now = Date.now(), v = hits.get(k);
      if (hits.size > 5000) for (const [a, b] of hits) if (b.until < now) hits.delete(a);
      if (!v || v.until < now) hits.set(k, { n: 1, until: now + rule[2] * 6e4 });
      else if (++v.n > rule[1]) throw new Oops('Too many tries. Please wait a little and try again. If you are in danger, call 112.', 429);
    }
  });

  const problem = (c: C, code: number, message: string) => {
    if (c.path.startsWith('/api/')) return c.reply.code(code).send({ error: message });
    const title = code === 404 ? 'We could not find that' : code === 403 ? 'You cannot open this' : code === 429 ? 'Please wait' : code >= 500 ? 'Something went wrong' : 'That did not work';
    return page(c, { title, status: code, body: h`${hero(title, message, h`<a class="btn" href="/">Go to the home page</a> <a class="btn line" href="/help">Get help</a>`)}` });
  };
  f.setErrorHandler((e: any, req, reply) => {
    const c = (req as any).ctx as C | undefined;
    if (!c) return reply.code(500).type('text/plain').send('Something went wrong. Please try again.');
    if (e instanceof Oops && e.code === 401) return back(c, '/signin?next=' + encodeURIComponent(req.method === 'GET' ? c.path : '/account'));
    if (e instanceof Oops && e.code === 428) return back(c, '/account/safety?next=' + encodeURIComponent(req.method === 'GET' ? c.path : '/admin'));
    if (e instanceof Oops) return problem(c, e.code, e.message);
    if (e.statusCode >= 400 && e.statusCode < 500) return problem(c, e.statusCode, 'Please go back and try again.');
    slip(); console.error(req.method, c.path, e);
    return problem(c, 500, 'This is our mistake, not yours. Please try again in a minute.');
  });
  f.setNotFoundHandler((req, reply) => { const c = (req as any).ctx as C | undefined; return c ? problem(c, 404, 'The page may have moved. Try the home page.') : reply.code(404).header('Cache-Control', 'no-store').type('text/plain').send('Not found') });

  const run = (fn: any) => async (req: any, reply: any) => { const r = await fn(req.ctx, req.body ?? {}, req.params ?? {}); return r === undefined ? reply : r };
  const app: App = { raw: f, get: (u, fn) => { f.get(u, run(fn)) }, post: (u, fn) => { f.post(u, run(fn)) } };
  publicPages(app); askPages(app); accountPages(app); teamPages(app); officePages(app); publishPages(app); adminPages(app); peoplePages(app); memberPages(app); communityPages(app); morePages(app); offerPages(app); carePages(app); rolePages(app); growPages(app); civicPages(app); networkPages(app); supportPages(app); profilePages(app); demoPages(app);
  f.get('/health', async () => { await db.q('SELECT 1'); return { ok: true } });
  f.get('/robots.txt', (_q, r) => r.type('text/plain').send(config.demo ? 'User-agent: *\nDisallow: /\n' : 'User-agent: *\nDisallow: /account\nDisallow: /team\nDisallow: /office\nDisallow: /admin\nDisallow: /members\nDisallow: /mentors\nDisallow: /questions\nDisallow: /q/\n'));
  return f;
}
