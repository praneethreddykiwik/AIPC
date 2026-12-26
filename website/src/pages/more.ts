import { h, raw, slugify, when } from '../html.ts';
import { page, hero, str, type App } from '../web.ts';
import { config, professions, subjects } from '../config.ts';
import { Oops } from '../questions.ts';
import { rank, wordsOf } from '../site.ts';
import { searchGuides } from './public.ts';

/** For each profession: the subjects it knows best, and one honest line about how it helps. Drafts for AIPC to check. */
const work: Record<string, [string[], string]> = {
  'Lawyer': [['law', 'work'], 'Explain rights, notices and agreements in words people can use.'], 'Accountant': [['tax', 'business'], 'Help with GST, records and the first tax return.'],
  'Business owner': [['business', 'work'], 'Guide first-time owners through the early decisions.'], 'Software professional': [['work', 'business'], 'Help people with online work, contracts and getting a business online.'],
  'Engineer': [['work', 'business'], 'Explain safety, permits and technical work to people who must decide.'], 'Doctor or health worker': [['work', 'other'], 'Point people to the right public health service. We never diagnose online.'],
  'Teacher or researcher': [['work', 'other'], 'Guide families through courses, forms and official help for students.'], 'Architect or designer': [['law', 'business'], 'Help people read a plan, a permit or a builder’s promise.'],
  'Artist or media worker': [['work', 'business'], 'Help other artists with contracts, payment and rights.'], 'Skilled worker': [['work', 'business'], 'Share how to price work, get paid and use official schemes.'],
  'Retired professional': [['work', 'law'], 'Your years of experience can guide those who have no one else to turn to.'], 'Other': [['other', 'business'], 'Every kind of professional can help. Tell us what you do.'],
};
/** Government services only. We say what each one is for and send people to the official website for the rules. */
const schemes: { name: string; who: string[]; what: string; url: string; subject: string }[] = [
  { name: 'myScheme', who: ['anyone'], subject: 'other', what: 'The government’s own search for central and state schemes. Answer a few questions about yourself and it lists what may fit.', url: 'https://www.myscheme.gov.in' },
  { name: 'Udyam registration', who: ['business'], subject: 'business', what: 'Registration for micro, small and medium businesses. There is no charge on the official website.', url: 'https://udyamregistration.gov.in' },
  { name: 'PM Vishwakarma', who: ['craft', 'business'], subject: 'business', what: 'For people who work with their hands and tools in traditional trades.', url: 'https://pmvishwakarma.gov.in' },
  { name: 'PM SVANidhi', who: ['business'], subject: 'business', what: 'Loans for street vendors.', url: 'https://pmsvanidhi.mohua.gov.in' },
  { name: 'e-Shram', who: ['worker', 'craft'], subject: 'work', what: 'The national register for workers in the unorganised sector.', url: 'https://eshram.gov.in' },
  { name: 'National Career Service', who: ['job'], subject: 'work', what: 'The government’s job search and career guidance website.', url: 'https://www.ncs.gov.in' },
  { name: 'EPFO', who: ['worker', 'job'], subject: 'work', what: 'Provident fund and pension for employees.', url: 'https://www.epfindia.gov.in' },
  { name: 'Legal aid (NALSA)', who: ['legal'], subject: 'law', what: 'Legal representation at no charge for those who qualify. You can also call 15100.', url: 'https://nalsa.gov.in' },
  { name: 'National Consumer Helpline', who: ['anyone', 'legal'], subject: 'law', what: 'Complaints about a shop, a company or an online order. You can also call 1915.', url: 'https://consumerhelpline.gov.in' },
];
const who: Record<string, string> = { business: 'I run or want to start a business', worker: 'I am a worker', craft: 'I work with my hands or tools', job: 'I am looking for a job', legal: 'I have a legal problem', anyone: 'Something else' };
const slug = slugify;

export function morePages(app: App) {
  app.get('/professions', c => page(c, { title: 'Professions', body: h`${hero('Your expertise can make a difference', 'Find your profession, and see how your experience can support others.')}<div class="wrap sect"><div class="grid three">${professions.map(p => h`<a class="card link" href="/professions/${slug(p)}"><h3>${p}</h3><p>${work[p][1]}</p></a>`)}</div></div>` }));
  app.get('/professions/:slug', async (c, _b, p) => {
    const name = professions.find(x => slug(x) === p.slug); if (!name) throw new Oops('We could not find this profession.', 404);
    const [subs, line] = work[name], [guides, teams, topics, events] = await Promise.all([Promise.all(subs.map(s => searchGuides(c.db.kept, '', s, 3))), c.db.kept.q(`SELECT c.slug,c.name,c.level,u.id,u.name head,u.show_photo AND u.photo<>'' pic FROM chapters c LEFT JOIN live_grants g ON g.chapter_id=c.id AND g.role='head' LEFT JOIN users u ON u.id=g.user_id WHERE c.open AND (c.subject=ANY($1::text[]) OR c.level='national') ORDER BY c.level='national', c.id LIMIT 6`, [subs]), c.db.kept.one(`SELECT count(*)::int n FROM talks WHERE parent_id IS NULL AND NOT open AND hidden_at IS NULL AND subject=ANY($1::text[])`, [subs]), c.db.kept.q(`SELECT p.* FROM posts p LEFT JOIN chapters c ON c.id=p.chapter_id WHERE p.kind='event' AND p.published AND p.starts_at>now() AND (p.profession=$1 OR (p.profession='' AND c.subject=ANY($2::text[]))) ORDER BY p.starts_at LIMIT 6`, [name, subs])]);
    return page(c, { title: name, body: h`${hero(name, line, h`<a class="btn" href="/account/verification">Start applying</a>`)}<div class="wrap read"><div><h2>Subjects you could help with</h2><ul class="chips">${subs.map(s => h`<li><a href="/help?subject=${s}">${subjects[s]}</a></li>`)}</ul>
<h2>How it works</h2><ol class="steps"><li><h3>Show us your profession</h3><p>A member of our verification team reviews your credentials.</p></li><li><h3>Join the discussions</h3><p>Verified members share what they know with each other.</p></li><li><h3>Answer questions</h3><p>AIPC approves experts for each subject separately. Being a member does not make you an expert.</p></li></ol>
${guides.flat().length ? h`<h2>Guides in your field</h2><div class="grid two2">${guides.flat().map(g => h`<a class="card link" href="/help/${g.slug}"><small>${subjects[g.subject]}</small><h3>${g.title}</h3><p>${g.summary}</p></a>`)}</div>` : ''}
<h2>Who leads these subjects</h2><div class="grid two2">${teams.map(t => h`<a class="card link" href="/chapters/${t.slug}"><small>${t.name}</small><h3>${t.head ?? 'To be announced'}</h3><p>${t.level === 'national' ? 'National team' : 'Chapter head'}${t.head && config.demo ? '. Demo person' : ''}</p></a>`)}</div>
<h2>Coming up</h2>${events.length ? events.map(e => h`<article class="card ev"><time datetime="${new Date(e.starts_at).toISOString()}">${when(e.starts_at)}</time><div><h3><a href="/events/${e.id}">${e.title}</a></h3><p>${e.body}</p><p><b>${e.place}</b></p></div></article>`) : h`<p>Nothing planned yet.</p>`}</div><aside><div class="card"><h2>Member discussions</h2><p class="count"><b>${topics!.n}</b> topics in these subjects</p><a href="/members">Open discussions</a></div></aside></div>` });
  });
  app.get('/schemes', c => {
    const f = c.req.query as any, w = who[f.who] ? f.who as string : '', text = str(f, 'q', 100), l = schemes.filter(s => !w || s.who.includes(w) || s.who.includes('anyone')), found = text ? rank(l, wordsOf(text), s => [s.name, s.what, subjects[s.subject]]) : l;
    return page(c, { title: 'Government schemes', body: h`${hero('Find a government scheme', 'We direct you to the official website, never to an agent.', h`<form class="find" action="/schemes"><input type="hidden" name="who" value="${w}"><input name="q" value="${text}" maxlength="100" aria-label="Search schemes" placeholder="Loan, pension, job"><button class="btn">Search</button></form>`)}<div class="wrap sect"><nav class="pills" aria-label="About you"><a href="/schemes"${w ? '' : raw(' aria-current="true"')}>All</a>${Object.entries(who).map(([k, t]) => h`<a href="/schemes?who=${k}"${k === w ? raw(' aria-current="true"') : ''}>${t}</a>`)}</nav>
<p class="note">Rules and dates change. The official website says if a scheme is open now and who can apply. Please never pay an agent for a government form that carries no fee.</p>
<div class="grid three">${(found.length ? found : schemes.slice(0, 1)).map(s => h`<article class="card"><small>${s.subject === 'other' ? 'For everyone' : subjects[s.subject]}</small><h3>${s.name}</h3><p>${s.what}</p><p><a class="btn line" href="${s.url}" target="_blank" rel="noopener noreferrer">${s.url.replace(/^https:\/\/(www\.)?/, '')}</a></p></article>`)}</div>
<div class="call"><div><h2>Not sure which one fits?</h2><p>Tell us about your situation, and a professional will help you choose.</p></div><a class="btn" href="/ask">Ask a question</a></div></div>` });
  });
}
