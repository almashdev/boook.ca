import type { Deck } from '@almash/kit/learn';

// The investor deck's slides (kit learn). Every figure names its source in this repository; values the repository does
// not hold are written as "to confirm". The old site's experience and reply-time claims are unverified and left out.
export const deck: Deck = {
  business: 'BOOOK',
  title: 'BOOOK: investor deck',
  asOf: '2026-11-14',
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
      'Guest account: stays, check-in details released after ID and payment, receipts, the signed agreement, cancellation requests.',
      'Staff portal: requests and offers, calendar, guest ID, money and holds, leads, the shared phone line, turnovers for crews.'
    ] },
    { kind: 'points', title: 'How it makes money', points: [
      'Guests pay per stay: nightly or monthly price, cleaning fee and the taxes set per city.',
      'Property owners: a management agreement with statements and payouts (build plan R4).',
      'Fees and margins: to confirm.'
    ] },
    { kind: 'figures', title: 'Quality rules in the product', figures: [
      { label: 'Real, live properties of a type a place needs before it gets a search page', value: '3', source: 'src/app/admin/seo/page.tsx' },
      { label: 'Offers open on one request at a time', value: '1', source: 'src/app/staff/requests/[id]/page.tsx' }
    ], note: 'No thin pages and no double offers: both are enforced by the site.' },
    { kind: 'text', title: 'The market', body: 'Travellers, families, workers on assignment and people between homes who need a short or monthly stay, starting in the Greater Toronto Area; and owners who want their property rented and cared for. Market size: to confirm.' },
    { kind: 'points', title: 'Traction', points: [
      'Release 1: property pages, city and area pages, stay requests, leads, the stay calendar, email and the shared phone line.',
      'Release 2: offers, instant book, nightly pricing and taxes, payments, damage deposit holds, the stay agreement and the guest portal.',
      'Release 3 (in progress): turnovers with photos, guest ID, late check-out, the deposit review.',
      'Stays, guests and revenue to date: to confirm.'
    ], note: 'Sources: docs/releases/r1.md, r2.md and r3.md.' },
    { kind: 'points', title: 'Team and operations', points: [
      'Staff roles: Admin, Sales, Service, Field, Finance, Guest support, Operations and Crew, each with its own academy path.',
      'Crews work from their phone: their jobs only, a checklist and photos.',
      'Two-step sign-in for every staff member, a log of every change, and money actions limited to Finance and Admin.'
    ] },
    { kind: 'points', title: 'Roadmap', points: [
      'R3: finish operations: self check-in, condition reports, damage and claims, maintenance, reviews, chat.',
      'R4: property owners: application, onboarding, the management agreement, the owner portal, statements and payouts.',
      'R2a: iOS and Android apps for guests, owners and crews.',
      'R5: channel feeds, languages, licence forms and protection products.'
    ], note: 'Source: docs/handoff/BUILD_PLAN.md.' },
    { kind: 'text', title: 'The ask', body: 'Amount, terms and use of funds: to confirm with the owner. Funds would go to signing property owners, marketing the places, and the releases above.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
