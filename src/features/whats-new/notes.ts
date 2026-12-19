import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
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
