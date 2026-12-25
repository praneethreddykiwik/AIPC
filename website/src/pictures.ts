import { h, raw } from './html.ts';
import type { T } from './i18n.ts';

/* An example rental agreement. Tapping a line explains it. Works without scripts. */
const gap = (w: number) => raw(`<i style="width:${w}px"></i>`);
const lines = (): [unknown, string, string][] => [
  [h`Owner ${gap(110)} Tenant ${gap(110)}`, 'Is the owner really the owner?', 'Ask for a document that shows who owns the home. Both full names and addresses belong here.'],
  [h`Rent ₹ ${gap(80)} a month`, 'When can the rent go up?', 'Look for the date, and by how much. If it says nothing, ask for it in writing.'],
  [h`Deposit ₹ ${gap(80)} returned in ${gap(44)} days`, 'When do you get it back?', 'Insist on a number of days. Pay by bank transfer, so there is proof.'],
  [h`Repairs paid by ${gap(130)}`, 'Who pays when the tap breaks?', 'Small repairs, big repairs, water and maintenance should each have a name beside them.'],
  [h`Notice ${gap(44)} days, either side`, 'How much warning do you get?', 'The same number should apply to you and to the owner.'],
  [h`Leaving early ${gap(140)}`, 'What if you must go sooner?', 'Check what it costs you, and whether you lose the deposit.'],
];
export const paper = (t: T) => h`<section class="paper-s" aria-labelledby="paper-h"><div class="wrap"><fieldset class="paperbox"><legend class="vh">${t('Choose a line of the agreement')}</legend><div class="sheet"><p class="ptitle" aria-hidden="true">${t('Rental agreement')}<small>${t('Example')}</small></p>${lines().map(([l, q, a], i) => h`<label class="pline"><input type="radio" name="pline" class="vh" value="${i}"${i === 2 ? raw(' checked') : ''}><b aria-hidden="true">${i + 1}</b><span>${l}</span><span class="vh">${t(q)}</span><span class="pa"><strong>${t(q)}</strong> ${t(a)}</span></label>`)}<div class="sigs" aria-hidden="true"><svg viewBox="0 0 130 50" width="130"><path d="M6 34c20-40 26-30 18-4s22-34 28-14-10 22 8 8 14-20 22-4 20 6 42-8" fill="none" stroke="#33505A" stroke-width="3" stroke-linecap="round"/></svg><svg viewBox="0 0 90 90" width="84"><circle cx="45" cy="45" r="40" fill="none" stroke="#a32318" stroke-width="4" stroke-dasharray="5 4"/><circle cx="45" cy="45" r="26" fill="none" stroke="#a32318" stroke-width="3"/><path fill="#a32318" d="M45 29l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z"/></svg></div></div>
<div class="pnotes"><h2 class="big" id="paper-h">${t('Read it before you sign')}</h2><p class="lead">${t('Tap a line to see what to check.')}</p><div class="pn">${lines().map(([, q, a]) => h`<div><h3>${t(q)}</h3><p>${t(a)}</p></div>`)}</div><a href="/help/what-to-check-before-you-sign-a-rental-agreement">${t('Open the full guide')}</a></div></fieldset></div></section>`;

/* What a professional can do with the time they have. */
const time: [string, string, string][] = [
  ['One hour', 'Answer one question', 'Your everyday expertise can resolve someone’s difficulty.'],
  ['One evening', 'Speak at an open session', 'Share your knowledge with an audience and take their questions.'],
  ['A few hours a month', 'Review answers from your peers', 'Every answer is reviewed by a second professional before it is sent.'],
  ['Every week', 'Help lead a chapter', 'Guide each question to the right expert. AIPC appoints its chapter heads.'],
];
export const clock = (t: T) => h`<section class="clock-s" aria-labelledby="clock-h"><div class="wrap"><div class="face-c" aria-hidden="true"><svg viewBox="0 0 400 400">${raw(Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 200 200)" stroke="#17231c" stroke-width="${i % 3 ? 5 : 10}" stroke-linecap="round" d="M200 22v${i % 3 ? 14 : 24}"/>`).join(''))}<g class="hand"><path stroke="#17231c" stroke-width="12" stroke-linecap="round" d="M200 200V62"/></g><path stroke="#17231c" stroke-width="12" stroke-linecap="round" d="M200 200V62"/><circle cx="200" cy="200" r="16" fill="#C8923F" stroke="#17231c" stroke-width="8"/></svg></div>
<fieldset><legend><h2 class="big" id="clock-h">${t('How would you like to contribute?')}</h2></legend><div class="tpick">${time.map(([n], i) => h`<label><input type="radio" name="hours" class="vh" value="${i}"${i ? '' : raw(' checked')}><span>${t(n)}</span></label>`)}</div><div class="tn">${time.map(([, a, b]) => h`<div><h3>${t(a)}</h3><p>${t(b)}</p></div>`)}</div></fieldset></div></section>`;
