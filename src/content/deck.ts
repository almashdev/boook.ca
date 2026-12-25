import type { Deck } from '@almash/kit/learn';

// The investor deck's slides (kit learn). Every figure names its source in this repository; values the repository does
// not hold are written as "to confirm". The old site's experience and reply-time claims are unverified and left out.
export const deck: Deck = {
  business: 'BOOOK',
  title: 'BOOOK: investor deck',
  asOf: '2026-12-25',
  slides: [
    { kind: 'title', title: 'BOOOK', subtitle: 'Short and monthly stays in managed properties: request, sign and pay on one page.' },
    { kind: 'points', title: 'The problem', points: [
      'Guests booking a short or monthly stay outside the big listing sites face slow replies, unclear totals and paperwork by email.',
      'Property owners who want their place rented and looked after have to handle guests, cleaning, damage and payouts themselves.',
      'Turnovers between stays are where quality slips: no checklist, no photos, no proof.'
    ] },
    { kind: 'points', title: 'Our answer', points: [
      'A request on the listing page, then one offer link: the price, the stay agreement and the payment in one place.',
      'A calendar that never double books, with blocks and bookings from listing sites.',
      'Turnovers with a checklist and photos of every room, and a damage deposit hold reviewed against those photos.'
    ] },
    { kind: 'points', title: 'The product', points: [
      'Public site with property pages, city and area pages, stay requests and instant book where the dates are free.',
      'Guest account: the next step of a stay, check-in details after ID and payment, the house guide, asks to change a stay, receipts and the signed agreement.',
      'Owner account: properties, a month calendar, performance, statements, payouts and a year summary.',
      'Staff portal: requests and offers, calendar, guest ID, money and holds, leads and their dashboard, a live visitor map, the shared phone line, turnovers for crews.',
      'Also on the site: small stays, boats, jet skis and chauffeurs from other businesses, free listings people post, and a partner\'s cars for rent booked on the partner\'s site.'
    ] },
    { kind: 'points', title: 'How it makes money', points: [
      'Guests pay per stay: nightly or monthly price, cleaning fee and the taxes set per city.',
      'Property owners: a management fee taken from each stay\'s nightly revenue after discounts, with monthly statements and payouts.',
      'Local businesses: posting a listing and asking for dates are free, and the visitor pays the business directly.',
      'Fees and margins: to confirm.'
    ] },
    { kind: 'figures', title: 'Quality rules in the product', figures: [
      { label: 'Real, live properties of a type a place needs before it gets a search page', value: '3', source: 'src/app/admin/seo/page.tsx' },
      { label: 'Offers open on one request at a time', value: '1', source: 'src/app/staff/requests/[id]/page.tsx' }
    ], note: 'No thin pages and no double offers: both are enforced by the site.' },
    { kind: 'text', title: 'The market', body: 'Travellers, families, workers on assignment and people between homes who need a short or monthly stay, starting in the Greater Toronto Area; owners who want their property rented and cared for; and visitors looking for small local stays, boats and chauffeurs across Canada. Market size: to confirm.' },
    { kind: 'points', title: 'Traction', points: [
      'The site is live at boook.ca.',
      'Built: property pages, requests, offers, instant book, payments, damage deposit holds, the stay agreement and calendar sync with listing sites.',
      'Built: operations (turnovers with photos, guest ID, problems, maintenance, damage claims, reviews, chat) and owner accounts with statements and payouts.',
      'Built: local businesses, and an agent for each of six staff roles, off until an Admin switches it on.',
      'iOS and Android app: built, not yet in the stores.',
      'Stays, guests and revenue to date: to confirm.'
    ], note: 'Sources: docs/releases, docs/changes and docs/owner/requirements.md.' },
    { kind: 'points', title: 'Team and operations', points: [
      'Staff roles: Admin, Sales, Service, Field, Finance, Guest support, Operations and Crew, each with its own academy path.',
      'Crews work from their phone: their jobs only, a checklist and photos.',
      'Agents do desk work for six roles and never move money.',
      'Two-step sign-in for every staff member, a log of every change, and money actions limited to Finance and Admin.'
    ] },
    { kind: 'points', title: 'Roadmap', points: [
      'The app: a first test build on real phones, then the App Store and Google Play.',
      'A connection for listing sites beyond calendar sync, and their booking emails turned into stays.',
      'The site in English and French.',
      'Short-term rental licence forms where a city needs them.',
      'Travel insurance and protection products.'
    ], note: 'Source: docs/handoff/BUILD_PLAN.md, R5.' },
    { kind: 'text', title: 'The ask', body: 'Amount, terms and use of funds: to confirm. Funds would go to signing property owners, marketing the places, and the work above.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
