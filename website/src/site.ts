import type { Q, Row } from './db.ts';

/** Text that the office team can change. Each save is kept, so an older version can be brought back. */
export const sitePages: Record<string, { name: string; url: string; title: string; lead: string; body: string }> = {
  about: { name: 'About AIPC', url: '/about', title: 'Professionals in the service of the nation', lead: 'We are the professionals’ wing of the Indian National Congress.', body: `Our members offer their knowledge and experience to help people with matters of work, business and the law.

[Draft text. AIPC will approve the final mission statement.]

## Our commitment to you

- The guidance you receive never depends on your political views or a donation.
- Your question is handled with care. We never use it for campaigning.
- If we are unable to help, we will tell you plainly and direct you to the right official service.

## Our place in the Congress

AIPC is part of the Indian National Congress. It is not a government service.

Joining AIPC does not make you a member of the Congress party. The two are separate.` },
  chairman: { name: 'Chairman’s message', url: '/leaders', title: 'Madhu Goud Yaskhi', lead: 'Chairman, All India Professionals’ Congress', body: 'Respected Shri Kharge Ji, Shri Rahul Gandhi Ji, dignitaries and my fellow professionals. I thank Kharge Ji for appointing me and Rahul Ji for his trust. I see this as a responsibility, not a position.\n\nProfessionals built this Congress in 1885, and today we must help rebuild our institutions. The right to vote must be protected, and no honest citizen left out. Disagreement is never anti-national, and truth must always defeat falsehood.\n\nWe will turn AIPC from a network into a movement: going beyond big cities, setting clear goals, building strong pillars, creating a friendly culture, and measuring our progress. To our young people: we will support you, then make way.\n\nIf not now, then never. If not you, then who? Jai Hind. Jai Congress.' },
  social: { name: 'Social media links', url: '/gallery', title: 'Follow us', lead: 'Our official pages on other websites.', body: '[AIPC will add its official social media links here.]' },
  contact: { name: 'Contact us', url: '/contact', title: 'Contact us', lead: 'We are here to help. Find answers to common questions, or get in touch with us.', body: `## Do I need an account to ask?

No. Share your question with your email address and phone number, and we will email you a private link to follow its progress.

## Is there a charge?

No. There is no charge for asking a question, or for one follow-up. You need not be a member or support any party.

## Who reads my question?

The chapter head, the professional who answers and the person who checks the answer. They do not see your name or contact details.

## The answer did not solve my problem

Open your private link and choose “I need more help”. Your question goes back with its full history.

## The sign-in code did not reach me

Please check your spam folder, then request a new code after a minute. If you saved backup codes, you can [use one of them](/signin/backup).

## I want to become a member

[See who can apply](/join). We verify your profession first. Payment is due only after approval.

## Contact us

Our phone number, email and address are at the top of this page.` },
  privacy: { name: 'Privacy', url: '/privacy', title: 'Your privacy', lead: 'What we keep, who sees it and what you can do.', body: `## When you ask a question

We keep your name, email, phone, place and question so that we can answer you. The person who answers does not see your name or contact details.

Verified members of our community can also read your question, unless you choose to keep it private. We remove your name and contact details first. You can take the question back at any time.

## In the open community

Everyone can read what you write in the [Community](/community), with the name you choose there. Your email and account name are never shown. You can delete your own messages at any time.

## What we never do

- Use your question for political campaigning
- Make your question public without asking you
- Sell your details

## When you apply to be a member

Only the verification team can open your document. We record each time it is opened, and delete it after the final decision.

## When you use the support chat

If automatic replies are on, an outside AI service writes them. We send it your messages, but not your name or account. We try to remove phone numbers and email addresses first. Please do not write private details. The conversation stays in your browser until you close the tab.

If you send a ticket, our support team keeps your name, contact details and message.

## When you sign in

We record the time and keep it for 180 days, so that we can notice misuse. Admins can see it. If you work on the AIPC team, admins also see the work you finish and how long it takes.

## Your photo

Your profile photo is optional. Only you can see it, unless you lead a team and choose to show it on our public pages.

## Cookies

We use only the cookies needed to sign you in, open your private question and remember your language. There is no tracking.

## Your choices

You can download your information or close your account from [your privacy choices](/account/privacy).

[Draft. AIPC’s legal and privacy advisers must approve the final text.]` },
  terms: { name: 'Terms', url: '/terms', title: 'Terms', lead: 'What you can expect from us, and what we ask of you.', body: `## Our answers

Answers are general guidance from professionals. They are not a decision on your case and do not replace your own lawyer, doctor or accountant.

## Emergencies

We do not handle emergencies. Call 112.

## What we ask

- Ask about a real problem of your own, or with permission
- Be respectful
- Do not send Aadhaar, bank or password details

## Membership

[Refund, renewal and tax rules to come from AIPC.]

[Draft. AIPC’s legal advisers must approve the final text.]` },
  respect: { name: 'Safe and respectful', url: '/respect', title: 'Your safety and dignity matter', lead: 'At our events, in our chapters and on this website.', body: `## What we do not accept

- Unwanted touching, comments, messages or pictures of a sexual kind
- Insults about gender, caste, religion, language, disability or who someone loves
- Using a role in AIPC to put pressure on anyone

## If it happens to you

1. Get to a safe place. In danger, call 112. Women can also call 181.
2. Keep messages and pictures as proof, if you have them.
3. [Tell us](/complaints). A person who was not involved will review it fairly.

AIPC also publishes its full policy against sexual harassment on [its official website](https://profcongress.in/?page_id=9853).

[Draft. AIPC will approve the final text and name the people who receive complaints.]` },
  accessibility: { name: 'Accessibility', url: '/accessibility', title: 'Accessibility', lead: 'We want everyone to be able to use this site.', body: `- You can use every page with a keyboard.
- If you ask your device to reduce motion, the moving scenes become simple pictures and text.
- Pages work on small phones and at large text sizes.
- You can ask a question even if scripts do not load.

The Telugu version is a draft. Emails, and what people write, stay in the language they were written in.

If something does not work for you, [tell us](/complaints).` },
};
export async function sitePage(db: Q, slug: string): Promise<Row> {
  return (await db.one(`SELECT p.*, u.name editor FROM pages p LEFT JOIN users u ON u.id=p.editor_id WHERE slug=$1 ORDER BY p.id DESC LIMIT 1`, [slug])) ?? { ...sitePages[slug], id: 0, photo: '' };
}

const stop = /^(the|and|for|not|you|your|what|will|can|how|does|with|have|has|are|was|from|that|this|need|want|when|who|she|him|her|his|its|but)$/;
export const wordsOf = (text: string) => [...new Set(text.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? [])].filter(w => !stop.test(w)).slice(0, 12);
/** Ranks rows by how many of the words they hold. Earlier fields count for more. */
export function rank<R extends Row>(rows: R[], words: string[], fields: (r: R) => string[], least = 1): R[] {
  const weight = [4, 2, 1];
  return rows.map(r => ({ r, n: words.reduce((n, w) => { const s = w.length > 4 ? w.replace(/(ing|es|s)$/, '') : w; return n + fields(r).reduce((k, f, i) => k + (f.toLowerCase().includes(s) ? weight[i] ?? 1 : 0), 0) }, 0) })).filter(x => x.n >= least).sort((a, b) => b.n - a.n).map(x => x.r);
}

/** Notes to ourselves, such as "[Draft. AIPC must approve this.]", stand alone in a paragraph. Only the office sees them, in the editor. A heading left with nothing under it goes too. */
export const withoutNotes = (body: string) => body.split(/\n{2,}/).filter(x => !/^\s*\[[^\]]+\]\s*$/.test(x)).filter((x, i, all) => !/^## [^\n]*$/.test(x.trim()) || (all[i + 1] !== undefined && !/^## /.test(all[i + 1].trim()))).join('\n\n');
/** A site page as visitors see it. */
export async function shownPage(db: Q, slug: string): Promise<Row> { const p = await sitePage(db, slug); return { ...p, body: withoutNotes(p.body) } }
