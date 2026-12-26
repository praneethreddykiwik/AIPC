import { esc } from './html.ts';
import { lines, more } from './te.ts';
import { second, secondLines } from './te-more.ts';
import { third, thirdLines } from './te-office.ts';
import { fourth, fourthLines } from './te-phase3.ts';
import { fifth, fifthLines } from './te-people.ts';
import { sixth, sixthLines } from './te-catchup.ts';
import { seventh, seventhLines } from './te-roles.ts';
import { eighth } from './te-words.ts';
import { ninth } from './te-community.ts';
/** Draft Telugu. A Telugu speaker must check every line before launch. Missing lines show in English. */
const te: Record<string, string> = {
  'Get help': 'సహాయం', 'Chapters': 'చాప్టర్లు', 'Leaders': 'నాయకులు', 'Updates': 'తాజా విషయాలు', 'About': 'మా గురించి', 'Sign in': 'సైన్ ఇన్', 'My account': 'నా ఖాతా', 'My work': 'నా పని', 'Ask a question': 'ప్రశ్న అడగండి', 'Menu': 'మెనూ',
  'Send your question. We carry it.': 'మీ ప్రశ్న పంపండి. మేము చేరవేస్తాం.', 'Free help from professionals, for anyone in India.': 'భారతదేశంలో ఎవరికైనా, నిపుణుల నుండి ఉచిత సహాయం.',
  'Your chapter gets it': 'మీ చాప్టర్‌కు చేరుతుంది', 'The head for your city or subject opens it and finds the right person.': 'మీ నగరం లేదా విషయం చూసే హెడ్ దాన్ని తెరిచి, సరైన వ్యక్తిని కనుగొంటారు.',
  'An expert answers': 'నిపుణులు జవాబిస్తారు', 'In plain words, with links to the official source.': 'సులభమైన మాటల్లో, అధికారిక లింకులతో.',
  'Someone checks it': 'మరొకరు సరిచూస్తారు', 'A second professional reads every answer before you do.': 'ప్రతి జవాబును మీకంటే ముందు మరో నిపుణులు చదువుతారు.',
  'Back to you, safely': 'భద్రంగా మీ దగ్గరకు', 'Only you and the people helping you can read it. Not solved? Just reply.': 'మీరు, మీకు సహాయం చేసేవారు మాత్రమే చదవగలరు. సమస్య తీరలేదా? జవాబు ఇవ్వండి.',
  'Where shall we start?': 'ఎక్కడ మొదలుపెడదాం?', 'Starting a business': 'వ్యాపారం ప్రారంభం', 'Licences and first steps': 'లైసెన్సులు, మొదటి అడుగులు', 'Rent and rights': 'అద్దె, హక్కులు', 'Deposits and agreements': 'డిపాజిట్లు, ఒప్పందాలు', 'My job': 'నా ఉద్యోగం', 'Pay, notice and contracts': 'జీతం, నోటీసు, ఒప్పందాలు', 'Tax and GST': 'పన్ను, GST', 'Who needs to register': 'ఎవరు నమోదు చేసుకోవాలి',
  'Talk to someone who knows': 'తెలిసిన వారితో మాట్లాడండి', 'Tell us what is wrong. A real professional answers, and it is free.': 'సమస్య ఏమిటో చెప్పండి. నిజమైన నిపుణులు జవాబిస్తారు, ఉచితంగా.', 'Your question': 'మీ ప్రశ్న', 'Example conversation': 'ఉదాహరణ సంభాషణ', 'Type your question': 'మీ ప్రశ్న రాయండి', 'Ask': 'అడగండి',
  'People, not a machine': 'యంత్రం కాదు, మనుషులు', 'You ask': 'మీరు అడుగుతారు', 'Use your own words. You do not need an account or a membership.': 'మీ మాటల్లో రాయండి. ఖాతా లేదా సభ్యత్వం అవసరం లేదు.', 'The right person replies': 'సరైన వ్యక్తి జవాబిస్తారు', 'Your local chapter finds a professional who knows your city and your subject.': 'మీ నగరం, మీ విషయం తెలిసిన నిపుణులను మీ చాప్టర్ కనుగొంటుంది.', 'A second person reads every answer first. Then it comes to you, privately.': 'ప్రతి జవాబును ముందు రెండో వ్యక్తి చదువుతారు. తర్వాత అది ప్రైవేట్‌గా మీకు వస్తుంది.',
  'From our chairman': 'మా ఛైర్మన్ నుండి', 'Put your expertise to public service': 'మీ నైపుణ్యాన్ని ప్రజా సేవకు అందించండి', 'Become a verified member for {fee} for two years. We check your profession first. You pay only after approval.': 'రెండేళ్లకు {fee}తో ధృవీకరించిన సభ్యులు అవ్వండి. ముందు మీ వృత్తిని సరిచూస్తాం. ఆమోదం తర్వాతే చెల్లించండి.', 'See who can apply': 'ఎవరు దరఖాస్తు చేయవచ్చు',
  'What is wrong?': 'సమస్య ఏమిటి?', 'Use your own words. Please leave out Aadhaar, bank and password details.': 'మీ మాటల్లో చెప్పండి. ఆధార్, బ్యాంక్, పాస్‌వర్డ్ వివరాలు రాయవద్దు.', 'Help us find the right person for you': 'మీకు సరైన వ్యక్తిని కనుగొనడంలో సాయపడండి', 'Your subject and place help us choose a professional who understands your situation.': 'మీ విషయం, మీ ప్రాంతం తెలిస్తే, మీ పరిస్థితిని అర్థం చేసుకోగల నిపుణులను ఎంచుకోగలం.', 'How may we reach you?': 'మిమ్మల్ని ఎలా సంప్రదించవచ్చు?', 'Your details stay private. The professional who answers does not see them.': 'మీ వివరాలు గోప్యంగా ఉంటాయి. జవాబిచ్చే నిపుణులకు అవి కనిపించవు.', 'Before you send it': 'పంపే ముందు', 'Subject': 'విషయం', 'State': 'రాష్ట్రం', 'District': 'జిల్లా', 'Your name': 'మీ పేరు', 'Email': 'ఈమెయిల్', 'Phone': 'ఫోన్', 'Reply in': 'జవాబు భాష', 'Next': 'తర్వాత', 'Choose': 'ఎంచుకోండి', 'Change': 'మార్చండి', 'Send question': 'ప్రశ్న పంపండి',
  'I agree that AIPC may use these details to answer my question.': 'నా ప్రశ్నకు జవాబివ్వడానికి AIPC ఈ వివరాలు వాడటానికి అంగీకరిస్తున్నాను.', 'Optional: my answer may help others after my personal details are removed.': 'ఐచ్ఛికం: నా వ్యక్తిగత వివరాలు తీసేసిన తర్వాత, నా జవాబు ఇతరులకు సహాయపడవచ్చు.', 'In danger? Call 112 now. Do not wait for a reply here.': 'ప్రమాదంలో ఉన్నారా? వెంటనే 112కు కాల్ చేయండి. ఇక్కడ జవాబు కోసం ఆగవద్దు.', 'These may already help': 'ఇవి ఇప్పటికే సహాయపడవచ్చు',
  'Received': 'అందింది', 'With an expert': 'నిపుణుల దగ్గర', 'Checked': 'సరిచూశారు', 'Answer ready': 'జవాబు సిద్ధం', 'Did this guidance help you?': 'ఈ మార్గదర్శకత్వం మీకు ఉపయోగపడిందా?', 'Yes, solved': 'అవును, తీరింది', 'I need more help': 'ఇంకా సహాయం కావాలి',
  'AIPC is part of the Indian National Congress. It is not a government service. Help never depends on membership, donation or political support.': 'AIPC భారత జాతీయ కాంగ్రెస్‌లో భాగం. ఇది ప్రభుత్వ సేవ కాదు. సహాయం సభ్యత్వం, విరాళం లేదా రాజకీయ మద్దతుపై ఎప్పుడూ ఆధారపడదు.',
  'My landlord will not return my deposit. What can I do?': 'మా ఇంటి యజమాని డిపాజిట్ తిరిగి ఇవ్వడం లేదు. నేనేం చేయగలను?', 'Sent to the Hyderabad chapter': 'హైదరాబాద్ చాప్టర్‌కు పంపాం', 'Do you have a written agreement, and when did you move out?': 'రాతపూర్వక ఒప్పందం ఉందా? ఎప్పుడు ఖాళీ చేశారు?', 'Yes. I moved out two months ago.': 'ఉంది. రెండు నెలల క్రితం ఖాళీ చేశాను.', 'A lawyer is writing your answer': 'న్యాయవాది జవాబు రాస్తున్నారు', 'Checked by a second person': 'రెండో వ్యక్తి సరిచూశారు', 'Your answer is ready. It covers what your agreement says, how to ask in writing, and where to go next.': 'మీ జవాబు సిద్ధం. ఒప్పందం ఏం చెబుతోంది, రాతపూర్వకంగా ఎలా అడగాలి, తర్వాత ఎక్కడికి వెళ్లాలి అన్నీ ఇందులో ఉన్నాయి.',
  'Search': 'వెతకండి', 'Choose where to go': 'ఎక్కడికి వెళ్లాలో ఎంచుకోండి', 'Get help. It is free.': 'సహాయం పొందండి. ఇది ఉచితం.', 'Ask a professional about work, business or the law. You do not need to be a member.': 'ఉద్యోగం, వ్యాపారం లేదా చట్టం గురించి నిపుణులను అడగండి. సభ్యత్వం అవసరం లేదు.', 'Find your people': 'మీ వారిని కలవండి', 'Chapters bring professionals together by city and by subject. We start in Telangana.': 'చాప్టర్లు నగరం, విషయం వారీగా నిపుణులను కలుపుతాయి. తెలంగాణతో మొదలుపెడుతున్నాం.', 'Find my chapter': 'నా చాప్టర్ కనుగొనండి', 'Join': 'చేరండి', 'Share what you know': 'మీకు తెలిసింది పంచుకోండి', 'for two years. We check your profession first, and you pay only after approval.': 'రెండేళ్లకు. ముందు మీ వృత్తిని సరిచూస్తాం. ఆమోదం తర్వాతే చెల్లించండి.', 'Chairman': 'ఛైర్మన్', 'Meet our chairman': 'మా ఛైర్మన్‌ను కలవండి',
  'A tradition of professional leadership': 'వృత్తి నిపుణుల నాయకత్వ సంప్రదాయం', 'Choose a profession': 'వృత్తిని ఎంచుకోండి', 'Ask about this': 'దీని గురించి అడగండి', 'Lawyers': 'న్యాయవాదులు', 'Accountants': 'అకౌంటెంట్లు', 'Founders': 'వ్యవస్థాపకులు', 'Engineers': 'ఇంజనీర్లు', 'Teachers': 'ఉపాధ్యాయులు', 'IT professionals': 'ఐటీ నిపుణులు', 'Architects': 'ఆర్కిటెక్టులు', 'Artists': 'కళాకారులు', 'Designers': 'డిజైనర్లు',
  'Rent, contracts, consumer rights and family matters.': 'అద్దె, ఒప్పందాలు, వినియోగదారుల హక్కులు, కుటుంబ విషయాలు.', 'Tax, GST and keeping your business papers in order.': 'పన్ను, GST, వ్యాపార పత్రాల నిర్వహణ.', 'Starting up, first licences and finding your feet.': 'వ్యాపారం ప్రారంభం, మొదటి లైసెన్సులు.', 'Building safety, technical work and training.': 'భవన భద్రత, సాంకేతిక పని, శిక్షణ.', 'Courses, exams and choosing what to study next.': 'కోర్సులు, పరీక్షలు, తర్వాత ఏం చదవాలి.', 'Online safety, digital tools and technology jobs.': 'ఆన్‌లైన్ భద్రత, డిజిటల్ సాధనాలు, టెక్నాలజీ ఉద్యోగాలు.', 'Plans, permissions and hiring the right builder.': 'ప్లాన్లు, అనుమతులు, సరైన బిల్డర్ ఎంపిక.', 'Contracts, copyright and getting paid fairly.': 'ఒప్పందాలు, కాపీరైట్, న్యాయమైన చెల్లింపు.', 'Branding, products and working with clients.': 'బ్రాండింగ్, ఉత్పత్తులు, క్లయింట్లతో పని.',
  'all of India': 'భారతదేశం అంతా',
};
for (const part of [ninth, eighth, more, second, third, fourth, fifth, sixth, seventh]) for (const [k, v] of Object.entries(part)) te[k] ??= v;
export type T = (s: string) => string;
export const translator = (lang: string): T => lang === 'te' ? s => te[s] ?? s : s => s;

// A phone number looks like a month and a year to the later lines, so it goes first.
const allLines: [RegExp, string][] = [[/^Call (\d+)$/, '$1కు కాల్ చేయండి'], ...seventhLines, ...lines, ...secondLines, ...thirdLines, ...fourthLines, ...fifthLines, ...sixthLines];
const plain = (s: string) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const swap = (s: string) => {
  const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/)!, key = plain(m[2]).replace(/\s+/g, ' ');
  if (!/[A-Za-z]/.test(key)) return s;
  if (Object.hasOwn(te, key)) return m[1] + esc(te[key]) + m[3];
  for (const [r, to] of allLines) { const x = key.match(r); if (x) return m[1] + esc(to.replace(/\$(\d)/g, (_, i) => te[x[+i]] ?? x[+i] ?? '')) + m[3] }
  return s;
};
/** Puts Telugu into a finished page, one piece of text at a time. What people wrote in a conversation is never touched. */
export function inTelugu(html: string) {
  let skip = '', deep = 0;
  return html.replace(/<(\/?)([a-zA-Z0-9]+)([^>]*)>|[^<]+/g, (all, close, tag, attrs) => {
    if (tag === undefined) return skip ? all : swap(all);
    tag = tag.toLowerCase();
    if (skip) { if (tag === skip) deep += close ? -1 : attrs.endsWith('/') ? 0 : 1; if (!deep) skip = ''; return all }
    if (!close && (['script', 'style', 'textarea'].includes(tag) || /\bdata-as-written\b/.test(attrs))) { skip = tag; deep = 1; return all }
    return /\s(?:placeholder|aria-label|alt|title|data-title)="/.test(attrs) ? all.replace(/(\s(?:placeholder|aria-label|alt|title|data-title)=")([^"]*)"/g, (_, a, v) => `${a}${swap(v)}"`) : all;
  });
}
