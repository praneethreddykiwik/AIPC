import { has, type User } from './auth.ts';

/**
 * Who may do what. This is the only list. Every private page and action asks for a right by name,
 * and the server checks it on every request. Scope (which chapter, which subject) is checked again where the work happens.
 */
export const rights = {
  inbox: ['Questions', 'See and pass on questions for their own chapter', ['head']],
  answer: ['Questions', 'Write answers to questions given to them', ['expert', 'head']],
  review: ['Questions', 'Check another person’s answer before it is sent', ['reviewer']],
  threads: ['Support', 'See where every question is, and move it on', ['support', 'admin']],
  open: ['Support', 'Open one private question for an hour, with a written reason', ['support', 'admin']],
  accounts: ['Support', 'Find an account and see its roles and status', ['support', 'admin']],
  overview: ['Control', 'Follow the whole organisation: teams, people, members and results', ['chairman', 'admin']],
  watch: ['Control', 'See how each person responds, what they did, and every member', ['admin']],
  mail: ['Support', 'See which emails failed and send them again', ['support', 'admin']],
  complaints: ['Support', 'Read and answer complaints', ['office', 'support', 'admin']],
  tickets: ['Support', 'Read and answer support tickets about the website', ['support', 'office', 'admin']],
  verify: ['Members', 'Open proof documents and decide applications', ['verifier']],
  moderate: ['Members', 'Hide or restore posts in member discussions', ['office', 'admin']],
  mentors: ['Members', 'Check people who want to mentor', ['office', 'admin']],
  content: ['Website', 'Write guides, news and events, and approve a guide someone else wrote', ['office', 'admin']],
  pages: ['Website', 'Change site pages, photos and videos', ['office', 'admin']],
  lessons: ['Website', 'Write lessons, and approve a lesson someone else wrote', ['office', 'admin']],
  events: ['Website', 'See who signed up for an event, and mark who came', ['office', 'admin']],
  policy: ['Website', 'Run policy topics and decide which evidence is shown', ['office', 'admin']],
  providers: ['Website', 'Keep the list of outside help. Two people check each entry', ['office', 'admin']],
  companies: ['Website', 'Decide about companies that offer support', ['office', 'admin']],
  chapters: ['Teams', 'Add, open or close chapters', ['office', 'admin']],
  people: ['Teams', 'Give or remove heads, experts, reviewers, verifiers and leaders', ['office', 'admin']],
  national: ['Control', 'See results by state, chapter and profession', ['leader', 'chairman', 'admin']],
  money: ['Money', 'Match membership payments and ask for a refund', ['finance']],
  refunds: ['Money', 'See payments, and agree to a refund someone else asked for', ['finance', 'admin']],
  power: ['Control', 'Give or remove the admin, chairman, support, office and finance roles', ['admin']],
  stop: ['Control', 'Pause an account or sign it out everywhere', ['admin']],
  settings: ['Control', 'Change time limits and the fee, and pause the service', ['admin']],
  health: ['Control', 'See if the site is healthy, and write down its costs', ['admin']],
  oldmembers: ['Control', 'Bring in the old member list', ['admin']],
  openings: ['Control', 'Check who opened a private question, and why', ['admin']],
  log: ['Control', 'Read the activity log', ['office', 'admin']],
  reports: ['Control', 'See totals, without names or question text', ['head', 'office', 'leader', 'chairman', 'support', 'admin']],
} as const satisfies Record<string, readonly [string, string, readonly string[]]>;
export type Right = keyof typeof rights;

export const may = (u: User | null, r: Right) => rights[r][2].some(x => has(u, x));
/** Roles that can reach other people's details or change the rules. Only an admin gives them, always with an end date. */
export const strongRoles = ['admin', 'chairman', 'support', 'office', 'finance'];
/** Pages that need the second sign-in step. */
export const guarded: Right[] = ['overview', 'threads', 'open', 'accounts', 'watch', 'mail', 'power', 'stop', 'settings', 'openings', 'health', 'oldmembers', 'money', 'refunds'];
