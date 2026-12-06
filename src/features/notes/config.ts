// REQ-085: the quiet blog at /notes (kit @almash/kit/blog). Boook's part: who writes, what about, which facts, which businesses a post may link.
import type { BlogConfig } from '@almash/kit/blog';

export const NOTES_PATH = '/notes';

export const NOTES: BlogConfig = {
  brandSlug: 'boook', brandName: 'Boook', origin: 'https://boook.ca', basePath: NOTES_PATH, cadenceDays: 3, maxLinks: 2,
  bannedTerms: ['stripe', 'helcim'],
  personas: [
    { id: 'desk', byline: 'Boook, from the booking desk', voice: 'Patient and clear, like the person who answers the guest messages and explains the process twice without minding. Short paragraphs, plain words, the occasional dry aside.' },
    { id: 'turnover', byline: 'The Boook turnover crew', voice: 'Practical and observant, like someone who has walked through forty empty rentals this week. Notices small physical details, no salesmanship.' }
  ],
  targets: [
    { key: 'cleanguys', name: 'CleanGuys', url: 'https://cleanguys.ca/', topics: ['property'], anchors: ['gutters, windows and pressure washing around Toronto', 'booking a single outside job', 'cleanguys.ca'] },
    { key: 'adrunners', name: 'AdRunners', url: 'https://adrunners.ca/', topics: ['promotion'], anchors: ['printing and distributing local flyers', 'a local print and distribution service', 'adrunners.ca'] },
    { key: 'ajar', name: 'Ajar', url: 'https://ajar.rent/', topics: ['gear'], anchors: ['renting gear from a neighbour', 'a marketplace where people rent things to each other', 'ajar.rent'] }
  ],
  topics: [
    { id: 'request-to-stay', title: 'How a stay request becomes a stay', brief: 'The steps from asking for dates to walking in.', tags: ['booking'],
      facts: ['A guest finds a property, requests dates, gets an offer, signs and pays.', 'Asking for dates costs nothing and does not hold the property; a request is not a booking.', 'The offer shows the price and fees.', 'The guest signs online before paying.', 'Before the stay the guest gives ID.', 'Check-in details appear only inside the check-in window.', 'After the stay the guest takes check-out photos, and the deposit is reviewed from them.', 'A guest support desk helps during a stay.'] },
    { id: 'deposit', title: 'What the damage deposit is for', brief: 'The refundable deposit, how it is held and when it is released.', tags: ['deposit'],
      facts: ['The refundable damage deposit is a hold on a card, set per property.', 'It is released after the check-out photos are reviewed.', 'It is not spent unless there is damage.', 'The check-out photos are what the review works from.'] },
    { id: 'qr-cross-sell', title: 'What the QR code at a property does', brief: 'The four choices behind a property QR code.', tags: ['qr'],
      facts: ['Each property has its own QR code with a short address.', 'The page behind it offers four choices: car rentals, boat and jet ski rentals, tickets, and chauffeur service.', 'The partner link carries the property as the source, so the partner can see which property sent the guest.', 'Crawlers and link previews are not counted as guest visits.'] },
    { id: 'turnover', title: 'What happens between two stays', brief: 'Turnovers, calendars and the outside jobs owners forget.', tags: ['property'],
      facts: ['Crews turn properties over between stays.', 'Calendars sync both ways with the Airbnb and VRBO feeds an owner connects.', 'The previous guest check-out photos are reviewed before the next stay.', 'Gutters, windows and driveways are among the first things guests notice.'] }
  ]
};
