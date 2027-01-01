import 'server-only';
import type { EntityFacts } from '@almash/kit/seo';
import { FIVE, bookHref, promoted } from '@/lib/offer';
import { ORIGIN, SUMMARY } from '@/lib/site-seo';
import { answerFaq, answerLinks } from '@almash/kit/answers';
import { FAQ } from '@/features/site/faq';
import { answers } from './answers';
import { catalogue, gatedPages, settings } from './public';

/** What AI assistants read about BOOOK: built from settings and real listings, never typed copy. */
export async function entityFacts(): Promise<EntityFacts> {
  const [s, list, gated, all] = await Promise.all([settings(), catalogue().catch(() => []), gatedPages().catch(() => []), answers()]);
  const real = list.filter((l) => !l.is_sample && promoted(l));
  return {
    name: 'BOOOK', url: ORIGIN, summary: SUMMARY, email: s.contact_email, phone: s.phone_e164, serviceArea: 'Toronto and the Greater Toronto Area, Ontario, Canada',
    sections: [
      answerLinks(all),
      { title: 'Main pages', links: [{ name: 'Everything you can book', path: '/book', note: 'Cars, boats, jet skis, small stays and chauffeurs in one list' }, { name: 'Pick a kind, we pick the place', path: '/pick', note: 'Say what, where and when; we pick the lowest price that fits' }, ...FIVE.map((k) => ({ name: k.label, path: bookHref(k.type) })), { name: 'Local stays, boats, jet skis and chauffeurs', path: '/find', note: 'Small businesses across Canada; request your dates for free' }, { name: 'Add your listing for free', path: '/post-a-listing', note: 'Stays, boats, jet skis, chauffeurs and cars' }, { name: 'For owners of small stays', path: '/owners', note: 'What BOOOK does and the fee' }, { name: 'List your property', path: '/list-your-property', note: 'How it works, the fee and the application' }, { name: 'Referral partners', path: '/partners', note: 'Earn a commission for referring guests and owners' }, { name: 'BOOOK Rewards', path: '/rewards', note: 'Points on every stay, codes for money off, tiers with birthday and holiday savings' }, { name: 'Cars for rent (booked through CarmaCars.ca)', path: '/cars-for-rent' }, { name: 'About BOOOK', path: '/about' }, { name: 'Questions and answers', path: '/faq' }, { name: 'Boat and jet ski licence rules in Ontario', path: '/guides/boat-and-jet-ski-licence-ontario', note: 'Operator card, rental checklist, age and horsepower' }, { name: 'Toronto short-term rental rules', path: '/guides/toronto-short-term-rental-rules', note: 'Registration, night limits, tax' }, { name: 'Guest guide', path: '/guide', note: 'Request, offer, signing, ID, check-in and check-out step by step' }, { name: 'Contact', path: '/contact' }, { name: 'Careers', path: '/careers' }] },
      { title: 'Places to stay', links: real.slice(0, 200).map((l) => ({ name: l.title, path: `/book/${l.slug}`, note: `${l.location}, from $${Math.round(l.price_cents / 100)} per ${l.price_unit}` })) },
      { title: 'Rentals by type and place', links: gated.slice(0, 200).map((g) => ({ name: g.title, path: g.path })) }
    ],
    facts: [['Check-in', `From ${s.check_in_time}`], ['Check-out', `By ${s.check_out_time}`],
      ...(s.fee_tiers.length ? [['Owner fee', s.fee_tiers.map((t) => `${t.from}${t.to === null ? '+' : t.to === t.from ? '' : ` to ${t.to}`} listings: ${t.pct}%`).join('; ')] as [string, string]] : [])],
    faq: [...answerFaq(all), ...FAQ]
  };
}
