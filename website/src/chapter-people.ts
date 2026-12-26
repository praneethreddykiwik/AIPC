/** People AIPC has named for a chapter. Real people only, with a photo AIPC sent. They have no account here, so they receive no questions through the website. */
export type Named = { chapter: string; name: string; photo: string; role: string; team: string; about: string };
export const named: Named[] = [
  { chapter: 'hyderabad', name: 'Pranneth Ramaswamy', photo: 'people/pranneth-ramaswamy.webp', role: 'IT Expert', team: 'Professional Chapter, Hyderabad', about: 'Brings professional knowledge of information technology to the chapter.' },
];
export const namedIn = (slugs: string[]) => named.filter(n => slugs.includes(n.chapter));
