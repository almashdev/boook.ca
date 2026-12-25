import type { Item } from '@almash/kit/search';
import { CATEGORY_LABELS } from '../../lib/cards.ts';
import { dollars, unitLabel } from '../../lib/money.ts';
import { amenity } from '../../lib/amenities.ts';
import { FAQ } from '../site/faq.ts';

// What the header search finds: listings, pages, guides, questions and places. `w` holds words people type that are not
// on screen. Pure: the route adds the listings and the places, the unit test checks the fixed part.
/** The id a question has on /faq, so the search opens the page at the answer. */
export const faqId = (question: string): string => question.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const page = (h: string, t: string, s: string, w = ''): Item => ({ g: 'pages', h, t, s, w });
const guide = (h: string, t: string, s: string): Item => ({ g: 'guides', h, t, s, w: 'help steps' });
export const FIXED: Item[] = [
  page('/book', 'Book a stay or an experience', 'Every place with its price and dates', 'homes apartments condos search listings available'), page('/saved', 'Saved places', 'The places you saved, side by side', 'favourites favorites wishlist heart compare'),
  page('/stays', 'Stays by type and size', 'Condos, houses, studios and more', 'apartment condo house studio'), page('/rentals', 'Rentals by place', 'Listings by neighbourhood, by the month too', 'monthly furnished'),
  page('/boats', 'Boats and jet skis', 'By type, group size and trip', 'yacht water lake'), page('/cars-for-rent', 'Cars for rent', 'Booked through CarmaCars.ca', 'vehicle suv rental'), page('/chauffeur', 'Chauffeur service', 'Airport transfers, weddings and more', 'driver limo airport'),
  page('/tickets', 'Tickets', 'By event, group and date', 'concert game events'), page('/services', 'Cars, boats, tickets and chauffeur', 'Add more to your stay', 'extras concierge'), page('/for', 'By occasion', 'Work, weddings, birthdays and more', 'corporate relocation insurance'),
  page('/compare', 'Compare', 'Stay types, boats and cars side by side'), page('/how-it-works', 'How it works', 'From your request to check-out', 'steps process'), page('/cancellation-policy', 'Cancellations', 'What you get back and when', 'refund cancel policy'),
  page('/owners', 'For owners', 'What we do for properties and vehicles', 'manage management host landlord fee'), page('/list-your-property', 'List your property', 'Apply in a few minutes', 'owner host landlord airbnb'), page('/#calculator', 'Income calculator', 'Estimate what your place could earn', 'earn owner revenue'),
  page('/partners', 'Referral partners', 'Earn by sending guests and owners', 'affiliate commission refer'), page('/rewards', 'BOOOK Rewards', 'Points on your stays', 'loyalty points'), page('/account', 'My account', 'Your stays, messages and payments', 'sign in login portal'),
  page('/about', 'About BOOOK', 'Who we are'), page('/contact', 'Contact', 'Write to the team', 'email phone help support'), page('/careers', 'Careers', 'Open roles', 'jobs work'), page('/terms', 'Terms of Service', 'The rules of the site', 'legal'), page('/privacy', 'Privacy Policy', 'What we keep and why', 'legal cookies data'),
  guide('/guide', 'Guest guide', 'Request, pay, ID, check-in and check-out'), guide('/owners/guide', 'Owner guide', 'Listing, agreement, statements and payouts'), guide('/partners/guide', 'Partner guide', 'Your link, referrals and commission'),
  ...FAQ.map((q): Item => ({ g: 'help', h: `/faq#${faqId(q.question)}`, t: q.question, s: q.answer.length > 90 ? `${q.answer.slice(0, 88).replace(/\s+\S*$/, '')}...` : q.answer, w: 'faq question' })),
];
export interface Found { slug: string; title: string; location: string; category: string; price_cents: number; price_unit: string; is_sample: boolean; amenities: string[]; bedrooms: number | null; property_type_label?: string | null }
export const listingItem = (l: Found): Item => ({ g: 'places', h: `/book/${l.slug}`, t: l.title, s: `${l.is_sample ? 'Sample listing, ' : ''}${l.location}, ${dollars(l.price_cents)} per ${unitLabel(l.price_unit as never)}`,
  w: [CATEGORY_LABELS[l.category] ?? '', l.property_type_label ?? '', l.bedrooms ? `${l.bedrooms} bedroom` : '', ...l.amenities.map((a) => amenity(a).label)].join(' ') });
