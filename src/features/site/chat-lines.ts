// What the live chat says first on a public page, up to four lines in a visit (platform REQ-145). Each line stands on its own and promises no
// price and no available date. Pages with nothing to ask about stay silent.
const QUIET = /^\/(careers|privacy|terms|cancellation-policy|post-a-listing|saved|rewards)(\/|$)/;
const ALL = ['Tell us your dates and where you want to be, and we help you choose.', 'Ask about a place, a car or a boat here. Common questions get an answer right away.', 'Leave your email in the chat and the answer reaches you there too.'];
const LINES: [RegExp, string[]][] = [
  [/^\/(owners|host|list-your-property|partners)(\/|$)/, ['Tell us about what you own, and we explain how it works with us.', 'Ask here what we take care of and what stays with you.']],
  [/^\/(stays|rentals)(\/|$)/, ['Tell us your dates and how many people are coming, and we check what fits.', 'Ask about check-in, parking or what the place has.']],
  [/^\/boats(\/|$)/, ['Tell us the day and how many people are coming, and we suggest a boat.', 'Ask what licence you need on the water.']],
  [/^\/(cars|car-models|cars-for-rent)(\/|$)/, ['Tell us your dates and the kind of car you have in mind.']],
  [/^\/chauffeur(\/|$)/, ['Tell us where, when and how many people, and we plan the ride with you.']],
  [/^\/(faq|how-it-works|answers|guide|guides|notes|compare)(\/|$)/, ['If your question is not on this page, write it here.']],
  [/^\/contact(\/|$)/, ['You can write to us here instead of the form.']],
];
export const chatLines = (path: string): readonly string[] | null => (QUIET.test(path) ? null : [...(LINES.find(([re]) => re.test(path))?.[1] ?? []), ...ALL].slice(0, 4));
