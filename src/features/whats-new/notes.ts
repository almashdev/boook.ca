import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2026-12-25', date: '2026-12-25', summary: 'Every staff role has an agent for its desk work.',
    items: [
      'Agents is a new page in the menu. Ask the agent of your role for something, and read what it did. Each agent is off until an Admin switches it on.',
      'An agent answers people who wait over 10 minutes, takes To dos nobody took and does a daily round. What needs a decision comes back to you as a To do.',
      'An agent never moves money, checks an ID, cancels a stay or gives a discount.',
      'Crew: Check-ins and My pay open again.'
    ] },
  { release: 'p2026-12-24', date: '2026-12-24', summary: 'Visitors has a live map.',
    items: [
      'Sales, Guest support and Admins: open Visitors to see who is on the site now on a street map, with the leads and stays of the last 7 days.',
      'Tap a pin for the town, the page and how the person found us. The map and the list under it update by themselves.'
    ] },
  { release: 'p2026-12-19', date: '2026-12-19', summary: 'Guests see a tip for the weekly stay price.',
    items: [
      'While a guest prices a stay of 4 to 6 nights, a tip says how many more nights reach the weekly stay price, with an Add nights button.',
      'A form that takes an email warns when it is an Apple Hide My Email address, which may not get our messages.'
    ] },
  { release: 'p2026-12-07', date: '2026-12-07', summary: 'The staff portal now has a What\'s new note.',
    items: [
      'What\'s new is in the menu bar: open it any time to read the latest changes.',
      'Report a bug is next to it: describe what happened and a screenshot goes with the report.',
      'The prize game and the chat sit in their own corners and no longer cover each other.',
      'Payouts to host and owner banks run through Airwallex once an Admin approves them.'
    ] }
];
