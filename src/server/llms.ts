import 'server-only';
import type { EntityFacts } from '@almash/kit/seo';
import { ORIGIN, SUMMARY } from '@/lib/site-seo';
import { catalogue, gatedPages, settings } from './public';

/** What AI assistants read about BOOOK: built from settings and real listings, never typed copy. */
export async function entityFacts(): Promise<EntityFacts> {
  const [s, list, gated] = await Promise.all([settings(), catalogue().catch(() => []), gatedPages().catch(() => [])]);
  const real = list.filter((l) => !l.is_sample);
  return {
    name: 'BOOOK', url: ORIGIN, summary: SUMMARY, email: s.contact_email, phone: s.phone_e164, serviceArea: 'Toronto and the Greater Toronto Area, Ontario, Canada',
    sections: [
      { title: 'Main pages', links: [{ name: 'Book a stay or an experience', path: '/book' }, { name: 'Local stays, boats, jet skis and chauffeurs', path: '/find', note: 'Small businesses across Canada; ask for dates for free' }, { name: 'Add your listing for free', path: '/post-a-listing', note: 'Stays, boats, jet skis, chauffeurs and cars' }, { name: 'Rental management for owners', path: '/owners', note: 'Property and vehicle management, investors, concierge partners' }, { name: 'List your property', path: '/list-your-property', note: 'Management for property owners: how it works, the fee and the application' }, { name: 'Referral partners', path: '/partners', note: 'Earn a commission for referring guests and owners' }, { name: 'BOOOK Rewards', path: '/rewards', note: 'Points on every stay, codes for money off, tiers with birthday and holiday savings' }, { name: 'Cars for rent (booked through CarmaCars.ca)', path: '/cars-for-rent' }, { name: 'About BOOOK', path: '/about' }, { name: 'Questions and answers', path: '/faq' }, { name: 'Guest guide', path: '/guide', note: 'Request, offer, signing, ID, check-in and check-out step by step' }, { name: 'Contact', path: '/contact' }, { name: 'Careers', path: '/careers' }] },
      { title: 'Places to stay', links: real.slice(0, 200).map((l) => ({ name: l.title, path: `/book/${l.slug}`, note: `${l.location}, from $${Math.round(l.price_cents / 100)} per ${l.price_unit}` })) },
      { title: 'Rentals by type and place', links: gated.slice(0, 200).map((g) => ({ name: g.title, path: g.path })) }
    ],
    facts: [['Check-in', `From ${s.check_in_time}`], ['Check-out', `By ${s.check_out_time}`],
      ...(s.fee_tiers.length ? [['Management fee', s.fee_tiers.map((t) => `${t.from}${t.to === null ? '+' : t.to === t.from ? '' : ` to ${t.to}`} listings: ${t.pct}%`).join('; ')] as [string, string]] : [])],
    faq: [{ question: 'How do I book?', answer: 'Pick a place, choose your dates and send a stay request. BOOOK checks the calendar and replies by email. Nothing is charged at the request step.' }]
  };
}
