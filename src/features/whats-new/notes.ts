import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2026-12-24', date: '2026-12-24', summary: 'A shorter menu, a search box, your own list for the day, and guests who change their stay themselves.',
    items: [
      'Everyone: the menu has up to 7 groups. On a phone your four main pages sit in a bar at the bottom. The search box finds a stay, guest, place, owner or lead.',
      'Everyone: My day lists what waits for you, also once by email each morning. A soft sound says when new work arrives; the sound button turns it off.',
      'Sales: Leads shows who to call first, with the reasons.',
      'Guest support: a guest can ask for more nights or another time. Approve or decline it on the stay page. A stay with no deposit hold or an open balance becomes a To do.',
      'Operations: Crew plan shows who has which turnover and how long it takes. Supplies says what to reorder. You can write a place\'s house guide.',
      'Crew: Check-ins, My pay, Crew plan and Supplies are in your menu.',
      'Finance: Search and files finds stays, payments and guests and saves the list as a file.',
      'Admin: settings are grouped by topic, with a find box and amounts in dollars. Pricing rules are ready and start switched off.',
      'Guests can save places, compare them and ask to hear when dates open. Owners see a month calendar, their performance and a year summary. The BOOOK app has all of it.'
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
